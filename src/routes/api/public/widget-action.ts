import { createFileRoute } from "@tanstack/react-router";
import {
  WIDGET_CORS as CORS,
  getWidgetPublicClient,
  clientIp,
  originAllowed,
  isSafePublicUrl,
  isWebhookDomainAllowed,
  checkRateLimit,
} from "@/lib/widget-guard.server";

async function hmacSha256Hex(secret: string, body: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(body));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const Route = createFileRoute("/api/public/widget-action")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request }) => {
        let body: { widget_key?: string; action_id?: string; session_id?: string; payload?: Record<string, any> };
        try { body = await request.json(); } catch {
          return new Response("Invalid JSON", { status: 400, headers: CORS });
        }
        if (!body.widget_key || !body.action_id) {
          return new Response("Missing fields", { status: 400, headers: CORS });
        }
        // Enforce payload shape + size before forwarding to operator webhooks
        const rawPayload = body.payload ?? {};
        if (
          rawPayload === null ||
          typeof rawPayload !== "object" ||
          Array.isArray(rawPayload)
        ) {
          return new Response("Invalid payload", { status: 400, headers: CORS });
        }
        let payloadSerialized: string;
        try { payloadSerialized = JSON.stringify(rawPayload); } catch {
          return new Response("Invalid payload", { status: 400, headers: CORS });
        }
        if (payloadSerialized.length > 8192) {
          return new Response("Payload too large", { status: 413, headers: CORS });
        }

        const supabase = getWidgetPublicClient();
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        // Load full widget context server-side (SECURITY DEFINER, service_role only)
        const { data: ctxRows } = await supabaseAdmin.rpc("get_widget_context", { _widget_key: body.widget_key });
        const ctx = (ctxRows ?? [])[0] as any;
        if (!ctx) return new Response("Unknown widget key", { status: 404, headers: CORS });

        // Origin check (H2)
        if (!originAllowed(request, ctx.allowed_origins)) {
          return new Response("Origin not allowed", { status: 403, headers: CORS });
        }

        // Rate limit (M2)
        if (!(await checkRateLimit(supabaseAdmin, body.widget_key, clientIp(request)))) {
          return new Response("Rate limit exceeded", { status: 429, headers: { ...CORS, "Retry-After": "60" } });
        }

        // Load action via service_role (public read policy is removed)
        const { data: action } = await supabaseAdmin
          .from("widget_actions")
          .select("id, kind, label, url, webhook_url, webhook_secret, workspace_id, enabled")
          .eq("id", body.action_id)
          .maybeSingle();
        if (!action || !action.enabled) return new Response("Action not found", { status: 404, headers: CORS });
        if (ctx.workspace_id !== action.workspace_id) {
          return new Response("Forbidden", { status: 403, headers: CORS });
        }

        const { data: evRows } = await supabaseAdmin.rpc("log_action_event", {
          _widget_key: body.widget_key,
          _action_id: action.id,
          _session_id: body.session_id ?? null,
          _kind: action.kind,
          _payload: body.payload ?? {},
        } as any);
        const ev = (evRows as any[])?.[0];

        if ((action.kind === "webhook" || action.kind === "form") && action.webhook_url && ev) {
          // H3: SSRF guard on webhook_url
          if (!isSafePublicUrl(action.webhook_url) || !isWebhookDomainAllowed(action.webhook_url, ctx.allowed_webhook_domains)) {
            await supabaseAdmin.rpc("mark_action_event_delivery", { _id: ev.id, _success: false, _error: "Webhook URL blocked by allowlist" } as any);
            return new Response(JSON.stringify({ ok: false, error: "Webhook URL blocked" }), { status: 400, headers: { ...CORS, "Content-Type": "application/json" } });
          }
          const payloadStr = JSON.stringify({
            event: "widget.action",
            action: { id: action.id, kind: action.kind, label: action.label },
            payload: body.payload ?? {},
            session_id: body.session_id ?? null,
            ts: new Date().toISOString(),
          });
          const headers: Record<string, string> = { "Content-Type": "application/json" };
          if (action.webhook_secret) headers["X-DocuMind-Signature"] = "sha256=" + (await hmacSha256Hex(action.webhook_secret, payloadStr));
          try {
            const res = await fetch(action.webhook_url, { method: "POST", headers, body: payloadStr, redirect: "error" });
            await supabaseAdmin.rpc("mark_action_event_delivery", { _id: ev.id, _success: res.ok, _error: res.ok ? undefined : `HTTP ${res.status}` } as any);
          } catch (e) {
            await supabaseAdmin.rpc("mark_action_event_delivery", { _id: ev.id, _success: false, _error: e instanceof Error ? e.message : String(e) } as any);
          }
        }

        const isHttpUrl = typeof action.url === "string" && /^https?:\/\//i.test(action.url);
        return new Response(JSON.stringify({
          ok: true,
          redirect_url: (action.kind === "booking" || action.kind === "link") && isHttpUrl ? action.url : null,
        }), { headers: { ...CORS, "Content-Type": "application/json" } });
      },
    },
  },
});
