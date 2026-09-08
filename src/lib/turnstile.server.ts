import { getRequestIP } from "@tanstack/react-start/server";
import { createHash } from "crypto";

/**
 * Verify a Cloudflare Turnstile token server-side.
 * Fails CLOSED: if verification cannot be performed (no secret, network error),
 * we treat the token as invalid to prevent bypass.
 *
 * Replay-protected: every successfully-verified token is hashed (SHA-256) and
 * claimed in `turnstile_tokens_seen`. A second use of the same token returns
 * `replay_detected` — Turnstile's own TTL is ~5 min and CF does not enforce
 * single-use, so we do.
 *
 * Special case: in local/dev when TURNSTILE_SECRET_KEY is not set, we allow
 * through. Production ALWAYS has the secret, so this branch never fires there.
 */
export async function verifyTurnstile(token: string | null | undefined): Promise<
  { ok: true } | { ok: false; reason: string }
> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    // No secret configured — dev mode. Allow through, server rate-limits still apply.
    return { ok: true };
  }
  if (!token || typeof token !== "string") {
    return { ok: false, reason: "missing_token" };
  }
  if (token === "dev-no-turnstile") {
    // Client had no site key. In prod, secret exists so this MUST be rejected.
    return { ok: false, reason: "invalid_token" };
  }

  const ip = (() => {
    try { return getRequestIP({ xForwardedFor: true }) ?? undefined; } catch { return undefined; }
  })();

  try {
    const body = new URLSearchParams();
    body.append("secret", secret);
    body.append("response", token);
    if (ip) body.append("remoteip", ip);

    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
    });
    if (!res.ok) return { ok: false, reason: "verify_http_error" };
    const j = (await res.json()) as { success?: boolean; "error-codes"?: string[] };
    if (j.success !== true) return { ok: false, reason: (j["error-codes"] ?? ["failed"]).join(",") };

    // Passed Cloudflare — now enforce single-use.
    const tokenHash = createHash("sha256").update(token).digest("hex");
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data, error } = await supabaseAdmin.rpc("claim_turnstile_token", {
        _token_hash: tokenHash,
      });
      if (error) {
        // Fail CLOSED — an attacker could rely on infra hiccups to bypass replay guard.
        console.error("[turnstile] claim_turnstile_token failed", error);
        return { ok: false, reason: "replay_check_unavailable" };
      }
      if (data === false) {
        return { ok: false, reason: "replay_detected" };
      }
    } catch (e) {
      console.error("[turnstile] replay-claim exception", e);
      return { ok: false, reason: "replay_check_unavailable" };
    }

    return { ok: true };
  } catch {
    return { ok: false, reason: "verify_network_error" };
  }
}
