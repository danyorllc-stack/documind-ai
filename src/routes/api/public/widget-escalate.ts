import { createFileRoute } from "@tanstack/react-router";
import {
  WIDGET_CORS as CORS,
  clientIp,
  originAllowed,
  checkRateLimit,
  isSafePublicUrl,
  isWebhookDomainAllowed,
  sanitizeSlackText,
  stripUnicodeControls,
} from "@/lib/widget-guard.server";

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string),
  );
}

async function fireSlackAlert(
  url: string,
  workspaceName: string,
  reason: string,
  transcript: string,
  name: string,
  email: string,
) {
  if (!isSafePublicUrl(url)) return { ok: false, error: "Unsafe Slack URL blocked" };
  try {
    const safeWs = sanitizeSlackText(workspaceName);
    const safeReason = sanitizeSlackText(reason);
    const safeName = sanitizeSlackText(name);
    const safeEmail = sanitizeSlackText(email);
    const safeTranscript = stripUnicodeControls(transcript).replace(/`/g, "'").slice(0, 1200);
    const body = JSON.stringify({
      text: `:wave: *Human handoff requested* — ${safeWs}\n*Reason:* ${safeReason}\n${name || email ? `*Visitor:* ${safeName || "—"} ${email ? `(${safeEmail})` : ""}` : ""}\n\`\`\`${safeTranscript}\`\`\``,
    });
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      redirect: "error",
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    return { ok: true as const };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

const SITE_NAME = "DocuMind AI";
const SENDER_DOMAIN = "notify.documind.agenticcore.tech";
const FROM_DOMAIN = "documind.agenticcore.tech";
const LOGO_URL = "https://documind.agenticcore.tech/__l5e/assets-v1/47edbc2b-405e-45db-83d1-0514244f35f9/logo.png";

async function fireEscalationEmail(
  to: string,
  workspaceName: string,
  reason: string,
  transcript: string,
  visitorName: string,
  visitorEmail: string,
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const subject = `[${workspaceName}] Human handoff requested`;
  const html = `
    <div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:560px;margin:auto;padding:32px 24px;color:#0f172a;background:#ffffff">
      <div style="text-align:center;margin-bottom:24px">
        <img src="${LOGO_URL}" alt="${SITE_NAME}" width="56" height="56" style="display:inline-block;border-radius:12px" />
        <div style="margin-top:10px;font-size:14px;font-weight:600;color:#0f172a">${SITE_NAME}</div>
      </div>
      <h2 style="margin:0 0 8px;font-size:20px;color:#0f172a">Human handoff requested</h2>
      <p style="margin:0 0 16px;color:#475569">${escapeHtml(workspaceName)}</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin-bottom:16px">
        <p style="margin:0 0 6px"><strong>Reason:</strong> ${escapeHtml(reason)}</p>
        ${visitorName || visitorEmail ? `<p style="margin:0"><strong>Visitor:</strong> ${escapeHtml(visitorName || "—")} ${visitorEmail ? `&lt;${escapeHtml(visitorEmail)}&gt;` : ""}</p>` : ""}
      </div>
      <h3 style="font-size:14px;margin:0 0 8px;color:#334155">Transcript excerpt</h3>
      <pre style="white-space:pre-wrap;background:#0f172a;color:#e2e8f0;padding:14px;border-radius:10px;font-size:12px;line-height:1.5;overflow-x:auto">${escapeHtml(transcript.slice(0, 3500))}</pre>
      <p style="margin-top:20px;font-size:12px;color:#94a3b8;text-align:center">${SITE_NAME} — reply from your dashboard, Escalations tab.</p>
    </div>`;
  const text = `Human handoff requested — ${workspaceName}\n\nReason: ${reason}\n${visitorName || visitorEmail ? `Visitor: ${visitorName || "—"} ${visitorEmail ? `<${visitorEmail}>` : ""}\n` : ""}\nTranscript:\n${transcript.slice(0, 3500)}`;

  const messageId = crypto.randomUUID();
  try {
    // Ensure unsubscribe token for recipient (required for transactional sends)
    let unsubscribeToken: string;
    const { data: existing } = await supabaseAdmin
      .from("email_unsubscribe_tokens")
      .select("token")
      .eq("email", to)
      .maybeSingle();
    if (existing?.token) {
      unsubscribeToken = existing.token;
    } else {
      unsubscribeToken = crypto.randomUUID().replace(/-/g, "");
      await supabaseAdmin
        .from("email_unsubscribe_tokens")
        .insert({ token: unsubscribeToken, email: to });
    }

    await supabaseAdmin.from("email_send_log").insert({
      message_id: messageId,
      template_name: "widget-escalation",
      recipient_email: to,
      status: "pending",
    });

    const { error } = await supabaseAdmin.rpc("enqueue_email" as any, {
      queue_name: "transactional_emails",
      payload: {
        message_id: messageId,
        idempotency_key: `widget-esc-${messageId}`,
        to,
        from: `${SITE_NAME} Alerts <notify@${FROM_DOMAIN}>`,
        sender_domain: SENDER_DOMAIN,
        subject,
        html,
        text,
        reply_to: visitorEmail || undefined,
        purpose: "transactional",
        label: "widget-escalation",
        unsubscribe_token: unsubscribeToken,
        queued_at: new Date().toISOString(),
      },
    } as any);

    if (error) {
      await supabaseAdmin.from("email_send_log").insert({
        message_id: messageId,
        template_name: "widget-escalation",
        recipient_email: to,
        status: "failed",
        error_message: error.message ?? "enqueue failed",
      });
      return { ok: false, error: error.message ?? "enqueue failed" };
    }
    return { ok: true as const };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export const Route = createFileRoute("/api/public/widget-escalate")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request }) => {
        let body: {
          widget_key?: string;
          session_id?: string;
          reason?: string;
          transcript?: string;
          visitor_name?: string;
          visitor_email?: string;
          turnstile_token?: string;
        };
        try {
          body = await request.json();
        } catch {
          return new Response("Invalid JSON", { status: 400, headers: CORS });
        }
        const widgetKey = body.widget_key;
        const reason =
          typeof body.reason === "string" && body.reason.trim().length > 0
            ? stripUnicodeControls(body.reason.trim()).slice(0, 200)
            : "Visitor requested human";
        const transcript = typeof body.transcript === "string" ? stripUnicodeControls(body.transcript).slice(0, 4000) : "";
        const visitorName =
          typeof body.visitor_name === "string" && body.visitor_name.trim().length > 0
            ? stripUnicodeControls(body.visitor_name.trim()).slice(0, 120)
            : null;
        const visitorEmail =
          typeof body.visitor_email === "string" && body.visitor_email.trim().length > 0
            ? stripUnicodeControls(body.visitor_email.trim().toLowerCase()).slice(0, 200)
            : null;
        if (visitorEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(visitorEmail)) {
          return new Response("Invalid email", { status: 400, headers: CORS });
        }
        if (!widgetKey) return new Response("Missing widget_key", { status: 400, headers: CORS });

        // F-3: When the client includes a Turnstile token, verify it (replay-
        // protected via SHA-256 claim in turnstile_tokens_seen).
        //
        // N-2 fix: When TURNSTILE_SECRET_KEY is configured server-side, a
        // token is REQUIRED. Previous logic only verified when the client
        // volunteered a token — an attacker simply omitted it to skip captcha.
        // Fail-closed model: no secret configured (dev/preview) => skip;
        // secret configured => token mandatory and must verify.
        if (process.env.TURNSTILE_SECRET_KEY) {
          const { verifyTurnstile } = await import("@/lib/turnstile.server");
          const cap = await verifyTurnstile(body.turnstile_token);
          if (!cap.ok) {
            return new Response(
              JSON.stringify({ error: "captcha_failed", reason: cap.reason }),
              { status: 403, headers: { ...CORS, "Content-Type": "application/json" } },
            );
          }
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: ctxRows } = await supabaseAdmin.rpc("get_widget_context", { _widget_key: widgetKey });
        const ctx = (ctxRows ?? [])[0] as any;
        if (!ctx) return new Response("Unknown widget key", { status: 404, headers: CORS });

        if (!originAllowed(request, ctx.allowed_origins)) {
          return new Response("Origin not allowed", { status: 403, headers: CORS });
        }
        const ip = clientIp(request);
        if (!(await checkRateLimit(supabaseAdmin, widgetKey, ip))) {
          return new Response("Rate limit exceeded", { status: 429, headers: { ...CORS, "Retry-After": "60" } });
        }

        // N-1: Pass client IP to create_escalation so DB-side dedup can
        // collapse spam that rotates session_id but shares an IP.
        const { data: escRows } = await supabaseAdmin.rpc("create_escalation", {
          _widget_key: widgetKey,
          _session_id: body.session_id ?? null,
          _reason: reason,
          _sentiment: null,
          _transcript_excerpt: transcript,
          _visitor_name: visitorName,
          _visitor_email: visitorEmail,
          _client_ip: ip,
        } as any);
        const esc = (escRows as any[])?.[0];

        if (esc) {
          const workspaceName = ctx.bot_name || "Widget";

          if (ctx.slack_webhook_url) {
            const urlOk = isWebhookDomainAllowed(ctx.slack_webhook_url, ctx.allowed_webhook_domains);
            const res = urlOk
              ? await fireSlackAlert(ctx.slack_webhook_url, workspaceName, reason, transcript, visitorName ?? "", visitorEmail ?? "")
              : { ok: false as const, error: "Slack URL blocked by webhook allowlist" };
            await supabaseAdmin.rpc("mark_escalation_slack", {
              _id: esc.id,
              _success: res.ok,
              _error: res.ok ? undefined : res.error,
            } as any);
          }

          if (ctx.escalation_email) {
            const res = await fireEscalationEmail(
              ctx.escalation_email,
              workspaceName,
              reason,
              transcript,
              visitorName ?? "",
              visitorEmail ?? "",
            );
            await supabaseAdmin.rpc("mark_escalation_email", {
              _id: esc.id,
              _success: res.ok,
              _error: res.ok ? undefined : res.error,
            } as any);
          }
        }

        return new Response(JSON.stringify({ ok: true }), {
          headers: { ...CORS, "Content-Type": "application/json" },
        });
      },
    },
  },
});
