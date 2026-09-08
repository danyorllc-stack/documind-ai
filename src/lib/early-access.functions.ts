import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const schema = z.object({
  email: z.string().trim().email().max(200),
});

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string),
  );
}

const SITE_NAME = "DocuMind AI";
const SENDER_DOMAIN = "notify.documind.agenticcore.tech";
const FROM_DOMAIN = "documind.agenticcore.tech";
const NOTIFY_TO = process.env.EARLY_ACCESS_NOTIFY_TO?.trim() || "";
const LOGO_URL = "https://documind.agenticcore.tech/__l5e/assets-v1/47edbc2b-405e-45db-83d1-0514244f35f9/logo.png";

export const requestEarlyAccess = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => schema.parse(input))
  .handler(async ({ data }) => {
    if (!NOTIFY_TO) throw new Error("Early-access notification recipient is not configured.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const safeEmail = escapeHtml(data.email);
    const html = `
      <div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:560px;margin:auto;padding:32px 24px;color:#0f172a;background:#ffffff">
        <div style="text-align:center;margin-bottom:24px">
          <img src="${LOGO_URL}" alt="${SITE_NAME}" width="56" height="56" style="display:inline-block;border-radius:12px" />
          <div style="margin-top:10px;font-size:14px;font-weight:600;color:#0f172a;letter-spacing:0.2px">${SITE_NAME}</div>
        </div>
        <h2 style="margin:0 0 8px;font-size:20px;color:#0f172a">New early-access request</h2>
        <p style="margin:0 0 16px;color:#475569">Someone requested early access to ${SITE_NAME}.</p>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px">
          <p style="margin:0"><strong>Email:</strong> ${safeEmail}</p>
          <p style="margin:8px 0 0;color:#475569;font-size:12px">Submitted ${new Date().toISOString()}</p>
        </div>
        <p style="margin:24px 0 0;font-size:12px;color:#94a3b8;text-align:center">${SITE_NAME} — notifications from notify@${FROM_DOMAIN}</p>
      </div>`;
    const text = `New early-access request for ${SITE_NAME}\n\nEmail: ${data.email}\nSubmitted: ${new Date().toISOString()}`;

    const messageId = crypto.randomUUID();

    // Ensure unsubscribe token exists for recipient (required for transactional sends)
    let unsubscribeToken: string;
    const { data: existing } = await supabaseAdmin
      .from("email_unsubscribe_tokens")
      .select("token")
      .eq("email", NOTIFY_TO)
      .maybeSingle();
    if (existing?.token) {
      unsubscribeToken = existing.token;
    } else {
      unsubscribeToken = crypto.randomUUID().replace(/-/g, "");
      await supabaseAdmin
        .from("email_unsubscribe_tokens")
        .insert({ token: unsubscribeToken, email: NOTIFY_TO });
    }

    await supabaseAdmin.from("email_send_log").insert({
      message_id: messageId,
      template_name: "early-access-request",
      recipient_email: NOTIFY_TO,
      status: "pending",
    });

    const { error } = await supabaseAdmin.rpc("enqueue_email" as any, {
      queue_name: "transactional_emails",
      payload: {
        message_id: messageId,
        idempotency_key: `early-access-${messageId}`,
        to: NOTIFY_TO,
        from: `${SITE_NAME} <notify@${FROM_DOMAIN}>`,
        sender_domain: SENDER_DOMAIN,
        subject: "New early-access request",
        html,
        text,
        reply_to: data.email,
        purpose: "transactional",
        label: "early-access-request",
        unsubscribe_token: unsubscribeToken,
        queued_at: new Date().toISOString(),
      },
    } as any);

    if (error) {
      console.error("[early-access] enqueue failed", error);
      await supabaseAdmin.from("email_send_log").insert({
        message_id: messageId,
        template_name: "early-access-request",
        recipient_email: NOTIFY_TO,
        status: "failed",
        error_message: error.message ?? "enqueue failed",
      });
      throw new Error("Failed to send request");
    }

    return { ok: true as const };
  });
