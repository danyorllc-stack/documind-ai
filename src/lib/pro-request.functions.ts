import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuthAccepted } from "@/integrations/supabase/require-acceptance";

const SITE_NAME = "DocuMind AI";
const SENDER_DOMAIN = "notify.documind.agenticcore.tech";
const FROM_DOMAIN = "documind.agenticcore.tech";
const LOGO_URL =
  "https://documind.agenticcore.tech/__l5e/assets-v1/47edbc2b-405e-45db-83d1-0514244f35f9/logo.png";

function escapeHtml(s: string) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string),
  );
}

function shell(body: string) {
  return `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:600px;margin:auto;padding:32px 24px;color:#0f172a;background:#ffffff">
    <div style="text-align:center;margin-bottom:24px">
      <img src="${LOGO_URL}" alt="${SITE_NAME}" width="56" height="56" style="display:inline-block;border-radius:12px" />
      <div style="margin-top:10px;font-size:14px;font-weight:600;color:#0f172a">${SITE_NAME}</div>
    </div>
    ${body}
    <p style="margin:32px 0 0;font-size:12px;color:#94a3b8;text-align:center">${SITE_NAME} — notifications from notify@${FROM_DOMAIN}</p>
  </div>`;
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
  if (error) console.error("[pro-request] enqueue failed", error);
}

const submitSchema = z.object({
  workspace_id: z.string().uuid(),
  contact_email: z.string().trim().email().max(200),
  company: z.string().trim().max(120).optional().nullable(),
  team_size: z.string().trim().max(60).optional().nullable(),
  monthly_documents: z.string().trim().max(60).optional().nullable(),
  use_case: z.string().trim().min(10).max(2000),
});

export const submitProRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuthAccepted])
  .inputValidator((i: unknown) => submitSchema.parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    // Verify caller is workspace owner
    const { data: ws, error: wsErr } = await supabase
      .from("workspaces")
      .select("id, owner_id, company_name")
      .eq("id", data.workspace_id)
      .maybeSingle();
    if (wsErr || !ws) throw new Error("Workspace not found");
    if (ws.owner_id !== userId) throw new Error("Only workspace owner can request Pro access");

    // Rate limit 3 per workspace per 24h
    const { data: allowed } = await supabase.rpc("check_rate_limit", {
      _key: `pro_request:${data.workspace_id}`,
      _max: 3,
      _window_seconds: 60 * 60 * 24,
    });
    if (allowed === false) throw new Error("Too many requests. Please try again later.");

    const { data: inserted, error: insErr } = await supabase
      .from("pro_access_requests")
      .insert({
        workspace_id: data.workspace_id,
        user_id: userId,
        contact_email: data.contact_email.toLowerCase(),
        company: data.company || null,
        team_size: data.team_size || null,
        monthly_documents: data.monthly_documents || null,
        use_case: data.use_case,
        status: "pending",
      })
      .select("*")
      .single();
    if (insErr) throw new Error(insErr.message);

    // Emails via service role queue
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const requesterHtml = shell(`
      <h2 style="margin:0 0 8px;font-size:20px">We received your Pro access request</h2>
      <p style="margin:0 0 16px;color:#475569">Thanks for reaching out. I’ll review your request and follow up if more information is needed.</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px">
        <p style="margin:0"><strong>Workspace:</strong> ${escapeHtml(ws.company_name)}</p>
        <p style="margin:8px 0 0"><strong>Use case:</strong> ${escapeHtml(data.use_case)}</p>
      </div>`);
    await enqueueMail(supabaseAdmin, {
      to: data.contact_email.toLowerCase(),
      subject: `${SITE_NAME} — Pro access request received`,
      html: requesterHtml,
      text: `We received your Pro access request for ${ws.company_name}. We will follow up within 1–2 business days.`,
      label: "pro-request-received",
    });

    // Notify super admins
    const { data: admins } = await supabaseAdmin
      .from("admin_roles")
      .select("user_id")
      .eq("tier", "super_admin")
      .is("revoked_at", null);
    const uids = (admins ?? []).map((a: any) => a.user_id);
    for (const uid of uids) {
      const { data: u } = await supabaseAdmin.auth.admin.getUserById(uid);
      const email = u?.user?.email;
      if (!email) continue;
      const adminHtml = shell(`
        <h2 style="margin:0 0 8px;font-size:20px">New Pro access request</h2>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px">
          <p style="margin:0"><strong>Workspace:</strong> ${escapeHtml(ws.company_name)}</p>
          <p style="margin:8px 0 0"><strong>Contact:</strong> ${escapeHtml(data.contact_email)}</p>
          <p style="margin:8px 0 0"><strong>Company:</strong> ${escapeHtml(data.company || "—")}</p>
          <p style="margin:8px 0 0"><strong>Team size:</strong> ${escapeHtml(data.team_size || "—")}</p>
          <p style="margin:8px 0 0"><strong>Monthly documents:</strong> ${escapeHtml(data.monthly_documents || "—")}</p>
          <p style="margin:8px 0 0"><strong>Use case:</strong> ${escapeHtml(data.use_case)}</p>
        </div>`);
      await enqueueMail(supabaseAdmin, {
        to: email,
        subject: `[${SITE_NAME}] Pro access request — ${ws.company_name}`,
        html: adminHtml,
        text: `New Pro access request from ${data.contact_email} (workspace: ${ws.company_name}).`,
        label: "pro-request-admin",
        replyTo: data.contact_email,
      });
    }

    return { ok: true as const, request: inserted };
  });

export const getMyProRequest = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuthAccepted])
  .inputValidator((i: unknown) => z.object({ workspace_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabase } = context as any;
    const { data: row } = await supabase
      .from("pro_access_requests")
      .select("*")
      .eq("workspace_id", data.workspace_id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    return row ?? null;
  });

async function assertSuperAdmin(supabase: any, userId: string) {
  const { data: uinfo } = await supabase.auth.getUser();
  const email = uinfo?.user?.email ?? "";
  const { data: ok } = await supabase.rpc("is_super_admin_user", { _user_id: userId, _email: email });
  if (!ok) throw new Error("Forbidden");
}

export const listProRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuthAccepted])
  .inputValidator((i: unknown) =>
    z.object({ status: z.enum(["all", "pending", "contacted", "approved", "declined"]).default("all") }).parse(i ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertSuperAdmin(supabase, userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let q = supabaseAdmin
      .from("pro_access_requests")
      .select("*, workspaces:workspace_id(company_name, owner_id)")
      .order("created_at", { ascending: false });
    if (data.status !== "all") q = q.eq("status", data.status);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

const updateSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["pending", "contacted", "approved", "declined"]),
  admin_notes: z.string().max(4000).optional().nullable(),
});

export const updateProRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuthAccepted])
  .inputValidator((i: unknown) => updateSchema.parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertSuperAdmin(supabase, userId);
    const { data: uinfo } = await supabase.auth.getUser();
    const actorEmail = uinfo?.user?.email ?? null;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: before } = await supabaseAdmin
      .from("pro_access_requests")
      .select("*, workspaces:workspace_id(company_name)")
      .eq("id", data.id)
      .maybeSingle();
    if (!before) throw new Error("Request not found");

    const { data: after, error: upErr } = await supabaseAdmin
      .from("pro_access_requests")
      .update({ status: data.status, admin_notes: data.admin_notes ?? null })
      .eq("id", data.id)
      .select("*")
      .single();
    if (upErr) throw new Error(upErr.message);

    // Audit
    await supabaseAdmin.from("admin_audit_log").insert({
      actor_user_id: userId,
      actor_email: actorEmail,
      actor_tier: "super_admin",
      actor_mode: "active",
      action: "pro_request.update",
      target_type: "pro_access_request",
      target_id: data.id,
      status: "success",
      before_snapshot: { status: before.status, admin_notes: before.admin_notes },
      after_snapshot: { status: after.status, admin_notes: after.admin_notes },
    });

    // Status-change email to requester (if status changed)
    if (before.status !== data.status) {
      const workspaceName = (before as any).workspaces?.company_name ?? "your workspace";
      const label: Record<string, string> = {
        pending: "Pending review",
        contacted: "We'll be in touch",
        approved: "Approved — Pro access granted",
        declined: "Update on your request",
      };
      const html = shell(`
        <h2 style="margin:0 0 8px;font-size:20px">${escapeHtml(label[data.status])}</h2>
        <p style="margin:0 0 12px;color:#475569">Your Pro access request for <strong>${escapeHtml(workspaceName)}</strong> is now <strong>${escapeHtml(data.status)}</strong>.</p>
        ${data.admin_notes ? `<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px"><p style="margin:0"><strong>Note from the project operator:</strong></p><p style="margin:8px 0 0;color:#475569;white-space:pre-wrap">${escapeHtml(data.admin_notes)}</p></div>` : ""}`);
      await enqueueMail(supabaseAdmin, {
        to: before.contact_email,
        subject: `${SITE_NAME} — ${label[data.status]}`,
        html,
        text: `Your Pro access request for ${workspaceName} is now: ${data.status}.${data.admin_notes ? `\n\nNote: ${data.admin_notes}` : ""}`,
        label: "pro-request-status",
      });
    }
    return { ok: true as const, request: after };
  });

export const amISuperAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuthAccepted])
  .handler(async ({ context }) => {
    const { supabase, userId } = context as any;
    const { data: uinfo } = await supabase.auth.getUser();
    const email = uinfo?.user?.email ?? "";
    const { data: ok } = await supabase.rpc("is_super_admin_user", { _user_id: userId, _email: email });
    return { isSuperAdmin: !!ok };
  });
