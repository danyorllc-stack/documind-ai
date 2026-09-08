import { createFileRoute } from "@tanstack/react-router";
import { WIDGET_CORS as CORS, originAllowed } from "@/lib/widget-guard.server";
import { signWidgetToken } from "@/lib/widget-token.server";

/**
 * Widget token refresh endpoint.
 *
 * The widget page mints an initial token at SSR (loader). Since tokens are
 * short-lived (default 5–15 min) and widget iframes can stay open for hours,
 * the widget JS calls this endpoint to get a fresh token before the current
 * one expires (and again when the server returns 401 `invalid_widget_token`
 * with reason=expired).
 *
 * Security posture:
 *  - Public endpoint (widgets embed on unknown customer sites) — no auth.
 *  - widget_key is looked up via SECURITY DEFINER RPC; unknown keys → 404.
 *  - Origin allowlist check (same rule as widget-chat) — mint tokens only
 *    for the origins the workspace admin configured. `allowed_origins = []`
 *    still allows same-origin so preview/staging works.
 *  - Token payload is origin-bound to the caller's `Origin` header, so a
 *    token minted for site A cannot be replayed against site B.
 */
export const Route = createFileRoute("/api/public/widget-token")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request }) => {
        let body: { widget_key?: string };
        try { body = await request.json(); }
        catch { return new Response("Invalid JSON", { status: 400, headers: CORS }); }
        const widgetKey = (body.widget_key ?? "").trim();
        if (!widgetKey || widgetKey.length > 128) {
          return new Response("Invalid widget_key", { status: 400, headers: CORS });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: ctxRows } = await supabaseAdmin.rpc("get_widget_context", { _widget_key: widgetKey });
        const ctx = (ctxRows ?? [])[0] as { workspace_id?: string; allowed_origins?: string[] | null } | undefined;
        if (!ctx) return new Response("Unknown widget", { status: 404, headers: CORS });

        if (!originAllowed(request, ctx.allowed_origins ?? null)) {
          return new Response("Origin not allowed", { status: 403, headers: CORS });
        }

        const origin = request.headers.get("origin");
        const ttlSec = 15 * 60; // 15 minutes — refresh well before expiry
        let token: string;
        try {
          token = await signWidgetToken({ workspaceKey: widgetKey, origin, ttlSec });
        } catch (err) {
          console.error("[widget-token] sign failed", err);
          return new Response("Token minting unavailable", { status: 500, headers: CORS });
        }

        return new Response(
          JSON.stringify({ token, expires_at: Math.floor(Date.now() / 1000) + ttlSec }),
          { status: 200, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } },
        );
      },
    },
  },
});
