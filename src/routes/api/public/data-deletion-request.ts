// Public endpoint: end-visitors (widget users) submit "delete my data" requests.
// Super admin approves/rejects in the Enterprise console.
import { createFileRoute } from "@tanstack/react-router";
import {
  WIDGET_CORS as CORS,
  clientIp,
  originAllowed,
  checkRateLimit,
} from "@/lib/widget-guard.server";

const SITE_NAME = "DocuMind AI";
const FROM_DOMAIN = "documind.agenticcore.tech";
const SENDER_DOMAIN = "notify.documind.agenticcore.tech";

function isEmail(s: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) && s.length <= 200;
}
function escapeHtml(s: string) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string),
  );
}

async function enqueueMail(
  supabaseAdmin: any,
  args: { to: string; subject: string; html: string; text: string; label: string; replyTo?: string },
) {
  const messageId = crypto.randomUUID();
  // Ensure unsubscribe token
  let token: string;
  const { data: existing } = await supabaseAdmin
    .from("email_unsubscribe_tokens")
    .select("token")
    .eq("email", args.to)
    .maybeSingle();
  if (existing?.token) token = existing.token;
  else {
    token = crypto.randomUUID().replace(/-/g, "");
    await supabaseAdmin.from("email_unsubscribe_tokens").insert({ token, email: args.to });
  }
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
      unsubscribe_token: token,
      queued_at: new Date().toISOString(),
    },
  } as any);
  if (error) console.error("[data-deletion-request] enqueue failed", error);
}

export const Route = createFileRoute("/api/public/data-deletion-request")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request }) => {
        // Uniform generic OK response — no enumeration oracles for widget-key
        // validity or per-email duplicate state. Real status is logged server-side.
        const genericOk = () =>
          new Response(JSON.stringify({ ok: true }), {
            status: 200, headers: { ...CORS, "Content-Type": "application/json" },
          });

        let body: { widget_key?: string; visitor_email?: string; reason?: string };
        try { body = await request.json(); } catch { return genericOk(); }
        const widgetKey = String(body.widget_key ?? "").trim();
        const emailRaw = String(body.visitor_email ?? "").trim().toLowerCase();
        const reason = String(body.reason ?? "").trim().slice(0, 1000);
        if (!widgetKey || !isEmail(emailRaw)) return genericOk();

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        // Look up workspace + allowed origins
        const { data: ctxRows } = await supabaseAdmin.rpc("get_widget_context", { _widget_key: widgetKey });
        const ctx = (ctxRows ?? [])[0] as any;
        if (!ctx?.workspace_id) {
          console.warn("[data-deletion-request] unknown widget key");
          return genericOk();
        }

        // Origin allowlist (defense in depth; not the security boundary)
        if (!originAllowed(request, ctx.allowed_origins)) {
          console.warn("[data-deletion-request] origin not allowed");
          return genericOk();
        }

        const ip = clientIp(request);
        if (!(await checkRateLimit(supabaseAdmin, widgetKey, ip))) {
          console.warn("[data-deletion-request] ip rate limit");
          return genericOk();
        }

        // Extra per-email rate limit: 2 requests / 24h per email+workspace
        const { data: dupAllowed } = await supabaseAdmin.rpc("check_rate_limit", {
          _key: `ddr:${ctx.workspace_id}:${emailRaw}`,
          _max: 2,
          _window_seconds: 60 * 60 * 24,
        });
        if (dupAllowed === false) {
          console.warn("[data-deletion-request] per-email dedup hit");
          return genericOk();
        }

        const { data: inserted, error: insErr } = await supabaseAdmin
          .from("data_deletion_requests")
          .insert({
            workspace_id: ctx.workspace_id,
            widget_key: widgetKey,
            visitor_email: emailRaw,
            reason: reason || null,
            ip_address: ip,
            user_agent: request.headers.get("user-agent")?.slice(0, 400) ?? null,
            status: "pending",
          })
          .select("id")
          .single();
        if (insErr) {
          console.error("[data-deletion-request] insert failed", insErr);
          return genericOk();
        }

        // Send acknowledgement to visitor
        await enqueueMail(supabaseAdmin, {
          to: emailRaw,
          subject: `${SITE_NAME} — Data deletion request received`,
          html: `<div style="font-family:system-ui,sans-serif;max-width:600px;margin:auto;padding:32px 24px;background:#fff;color:#0f172a">
            <h2 style="margin:0 0 8px;font-size:20px">We received your request</h2>
            <p style="margin:0 0 12px;color:#475569">Your request to delete all personal data associated with <strong>${escapeHtml(emailRaw)}</strong> has been received. The project operator will review and process it.</p>
            <p style="margin:0;color:#475569">You will receive a confirmation email once your data has been erased.</p>
            <p style="margin:24px 0 0;font-size:12px;color:#94a3b8">Sent by ${SITE_NAME}</p>
          </div>`,
          text: `We received your data deletion request for ${emailRaw}. You will receive confirmation once it is processed.`,
          label: "data-deletion-received",
        });

        // Notify super admins — DB is the single source of truth for admin identity.
        const { data: adminRows } = await supabaseAdmin.rpc("list_super_admin_emails" as any);
        const superEmails: string[] = Array.isArray(adminRows)
          ? (adminRows as Array<{ email: string }>).map((r) => r.email).filter(Boolean)
          : [];
        for (const adminEmail of superEmails) {
          await enqueueMail(supabaseAdmin, {
            to: adminEmail,
            subject: `[${SITE_NAME}] New data deletion request`,
            html: `<div style="font-family:system-ui,sans-serif;max-width:600px;margin:auto;padding:32px 24px;background:#fff;color:#0f172a">
              <h2 style="margin:0 0 8px;font-size:20px">New data deletion request</h2>
              <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px">
                <p style="margin:0"><strong>Visitor email:</strong> ${escapeHtml(emailRaw)}</p>
                <p style="margin:8px 0 0"><strong>Widget key:</strong> ${escapeHtml(widgetKey)}</p>
                ${reason ? `<p style="margin:8px 0 0"><strong>Reason:</strong> ${escapeHtml(reason)}</p>` : ""}
              </div>
              <p style="margin:16px 0 0;color:#475569">Review and approve in the Enterprise → GDPR panel.</p>
            </div>`,
            text: `New data deletion request from ${emailRaw} (widget: ${widgetKey}). Review in Enterprise → GDPR.`,
            label: "data-deletion-admin-notify",
            replyTo: emailRaw,
          });
        }

        return new Response(JSON.stringify({ ok: true, id: inserted.id }), {
          status: 200, headers: { ...CORS, "Content-Type": "application/json" },
        });
      },
    },
  },
});
