// Super-admin server functions for visitor-submitted data deletion requests.
// Public submission lives at /api/public/data-deletion-request.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuthAccepted } from "@/integrations/supabase/require-acceptance";

const SITE_NAME = "DocuMind AI";
const FROM_DOMAIN = "documind.agenticcore.tech";
const SENDER_DOMAIN = "notify.documind.agenticcore.tech";

function escapeHtml(s: string) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string),
  );
}

async function ensureUnsubToken(supabaseAdmin: any, email: string): Promise<string> {
  const { data } = await supabaseAdmin
    .from("email_unsubscribe_tokens")
    .select("token")
    .eq("email", email)
    .maybeSingle();
  if (data?.token) return data.token;
  const token = crypto.randomUUID().replace(/-/g, "");
  await supabaseAdmin.from("email_unsubscribe_tokens").insert({ token, email });
  return token;
}

async function enqueueMail(
  supabaseAdmin: any,
  args: { to: string; subject: string; html: string; text: string; label: string; replyTo?: string },
) {
  const messageId = crypto.randomUUID();
  const unsubscribeToken = await ensureUnsubToken(supabaseAdmin, args.to);
  await supabaseAdmin.from("email_send_log").insert({
    message_id: messageId,
    template_name: args.label,
    recipient_email: args.to,
    status: "pending",
  });
  const { error } = await supabaseAdmin.rpc("enqueue_email" as any, {
    queue_name: "transactional_emails",
    payload: {
      message_id: messageId,
      idempotency_key: `${args.label}-${messageId}`,
      to: args.to,
      from: `${SITE_NAME} <notify@${FROM_DOMAIN}>`,
      sender_domain: SENDER_DOMAIN,
      subject: args.subject,
      html: args.html,
      text: args.text,
      reply_to: args.replyTo,
      purpose: "transactional",
      label: args.label,
      unsubscribe_token: unsubscribeToken,
      queued_at: new Date().toISOString(),
    },
  } as any);
  if (error) console.error("[data-deletion] enqueue failed", error);
}

async function assertSuperAdmin(supabase: any, userId: string) {
  const { data: uinfo } = await supabase.auth.getUser();
  const email = uinfo?.user?.email ?? "";
  const { data: ok } = await supabase.rpc("is_super_admin_user", { _user_id: userId, _email: email });
  if (!ok) throw new Error("Forbidden");
}

export const listDataDeletionRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuthAccepted])
  .inputValidator((i: unknown) =>
    z.object({
      status: z.enum(["all", "pending", "approved", "rejected"]).default("all"),
    }).parse(i ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertSuperAdmin(supabase, userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let q = supabaseAdmin
      .from("data_deletion_requests")
      .select("*, workspaces:workspace_id(company_name)")
      .order("created_at", { ascending: false })
      .limit(200);
    if (data.status !== "all") q = q.eq("status", data.status);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

const processSchema = z.object({
  id: z.string().uuid(),
  action: z.enum(["approve", "reject"]),
  notes: z.string().trim().max(2000).optional().nullable(),
});

export const processDataDeletionRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuthAccepted])
  .inputValidator((i: unknown) => processSchema.parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertSuperAdmin(supabase, userId);
    const { data: uinfo } = await supabase.auth.getUser();
    const actorEmail = uinfo?.user?.email ?? null;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: req, error: rErr } = await supabaseAdmin
      .from("data_deletion_requests")
      .select("*, workspaces:workspace_id(company_name)")
      .eq("id", data.id)
      .maybeSingle();
    if (rErr || !req) throw new Error("Request not found");
    if (req.status !== "pending") throw new Error("Request already processed");

    let deletedCount: number | null = null;

    if (data.action === "approve") {
      // Perform the actual GDPR erase via the existing SECURITY DEFINER RPC.
      // That RPC checks auth.uid() workspace membership, so call it as the
      // super admin (they may not be a member). Do erase via service role.
      const emailLower = req.visitor_email.toLowerCase();
      const { data: leads } = await supabaseAdmin
        .from("widget_leads")
        .select("session_id")
        .eq("workspace_id", req.workspace_id)
        .eq("email", emailLower);
      const sessIds = (leads ?? []).map((l: any) => l.session_id).filter(Boolean);

      const { count: leadsDel } = await supabaseAdmin
        .from("widget_leads")
        .delete({ count: "exact" })
        .eq("workspace_id", req.workspace_id)
        .eq("email", emailLower);
      deletedCount = leadsDel ?? 0;

      if (sessIds.length) {
        await supabaseAdmin
          .from("visitor_chats")
          .delete()
          .eq("workspace_id", req.workspace_id)
          .in("session_id", sessIds);
      }
      await supabaseAdmin
        .from("escalation_alerts")
        .delete()
        .eq("workspace_id", req.workspace_id)
        .eq("visitor_email", emailLower);

      // Audit into gdpr_requests for compliance
      await supabaseAdmin.from("gdpr_requests").insert({
        workspace_id: req.workspace_id,
        requested_by: userId,
        request_type: "delete",
        subject_identifier: emailLower,
        status: "completed",
        result_summary: {
          deleted_leads: deletedCount,
          source: "visitor_request",
          data_deletion_request_id: req.id,
        },
        processed_at: new Date().toISOString(),
      });
    }

    const newStatus = data.action === "approve" ? "approved" : "rejected";
    const { data: updated, error: upErr } = await supabaseAdmin
      .from("data_deletion_requests")
      .update({
        status: newStatus,
        processed_by: userId,
        processed_at: new Date().toISOString(),
        processed_notes: data.notes ?? null,
        deleted_row_count: deletedCount,
      })
      .eq("id", data.id)
      .select("*")
      .single();
    if (upErr) throw new Error(upErr.message);

    // Admin audit log
    await supabaseAdmin.from("admin_audit_log").insert({
      actor_user_id: userId,
      actor_email: actorEmail,
      actor_tier: "super_admin",
      actor_mode: "active",
      action: `data_deletion_request.${data.action}`,
      target_type: "data_deletion_request",
      target_id: data.id,
      status: "success",
      after_snapshot: { status: newStatus, deleted_row_count: deletedCount },
    });

    // Notify visitor
    const wsName = (req as any).workspaces?.company_name ?? "the workspace";
    const isApproved = data.action === "approve";
    const subject = isApproved
      ? `${SITE_NAME} — Your data has been deleted`
      : `${SITE_NAME} — Update on your data deletion request`;
    const heading = isApproved ? "Your data has been deleted" : "Update on your request";
    const bodyLine = isApproved
      ? `As requested, all personal data associated with your email <strong>${escapeHtml(req.visitor_email)}</strong> has been permanently removed from ${escapeHtml(wsName)}'s chatbot records.`
      : `We were unable to process your data deletion request for ${escapeHtml(wsName)} at this time.`;
    const html = `<div style="font-family:system-ui,sans-serif;max-width:600px;margin:auto;padding:32px 24px;background:#fff;color:#0f172a">
      <h2 style="margin:0 0 8px;font-size:20px">${heading}</h2>
      <p style="margin:0 0 12px;color:#475569">${bodyLine}</p>
      ${data.notes ? `<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px"><p style="margin:0"><strong>Note from the project operator:</strong></p><p style="margin:8px 0 0;color:#475569;white-space:pre-wrap">${escapeHtml(data.notes)}</p></div>` : ""}
      <p style="margin:24px 0 0;font-size:12px;color:#94a3b8">Sent by ${SITE_NAME}</p>
    </div>`;
    await enqueueMail(supabaseAdmin, {
      to: req.visitor_email.toLowerCase(),
      subject,
      html,
      text: `${heading}\n\n${bodyLine.replace(/<[^>]+>/g, "")}${data.notes ? `\n\nNote: ${data.notes}` : ""}`,
      label: "data-deletion-processed",
    });

    return { ok: true as const, request: updated, deleted_count: deletedCount };
  });
