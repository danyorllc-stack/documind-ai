import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { verifyTurnstile } from "@/lib/turnstile.server";

const schema = z.object({
  email: z.string().trim().toLowerCase().email().max(320),
  turnstileToken: z.string().nullable().optional(),
  redirectTo: z.string().url().optional(),
});

// Exact-match allowlist only — no wildcard suffixes. Shared PaaS TLDs
// (e.g. *.lovable.app) are multi-tenant and cannot be trusted as a suffix.
const ALLOWED_REDIRECT_HOSTS = new Set([
  "documind.agenticcore.tech",
  "hello-world-buddy-1063.lovable.app",
  "localhost",
  "127.0.0.1",
]);

function safeRedirect(url: string | undefined, origin: string): string {
  const fallback = `${origin}/reset-password`;
  if (!url) return fallback;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.hostname !== "localhost" && u.hostname !== "127.0.0.1") return fallback;
    if (!ALLOWED_REDIRECT_HOSTS.has(u.hostname)) return fallback;
    // Force path onto reset-password to prevent open-redirect via allowed host
    if (!u.pathname.startsWith("/reset-password")) u.pathname = "/reset-password";
    return u.toString();
  } catch { return fallback; }
}

export const Route = createFileRoute("/api/public/forgot-password")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: unknown;
        try { body = await request.json(); } catch { return Response.json({ ok: true }); }
        const parsed = schema.safeParse(body);
        // Always respond generically to prevent email enumeration.
        if (!parsed.success) return Response.json({ ok: true });
        const { email, turnstileToken, redirectTo } = parsed.data;

        const cf = await verifyTurnstile(turnstileToken ?? null);
        if (!cf.ok) return Response.json({ ok: true });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        // Rate limit by email + IP-ish key (email is stable identifier)
        const { data: allowed } = await supabaseAdmin.rpc("check_rate_limit", {
          _key: `forgot_password:${email}`,
          _max: 5,
          _window_seconds: 60 * 60,
        });
        if (allowed === false) return Response.json({ ok: true });

        const origin = new URL(request.url).origin;
        const redirect = safeRedirect(redirectTo, origin);

        try {
          await supabaseAdmin.auth.resetPasswordForEmail(email, { redirectTo: redirect });
        } catch (e) {
          console.error("[forgot-password] resetPasswordForEmail failed", e);
        }
        return Response.json({ ok: true });
      },
    },
  },
});
