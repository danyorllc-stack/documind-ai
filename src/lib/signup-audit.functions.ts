import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, getRequestIP } from "@tanstack/react-start/server";
import { createHash } from "crypto";

function normalizeEmail(raw: string): string {
  return String(raw || "").trim().toLowerCase();
}

function hashEmail(normalized: string): string {
  return createHash("sha256").update(normalized).digest("hex");
}

/**
 * Records a signup attempt and enforces per-IP + per-email rate limits.
 * Returns { allowed: true } if signup can proceed, { allowed: false } if rate-limited.
 * Called BEFORE supabase.auth.signUp on the client. Uses service role to write
 * to signup_attempts (RLS-locked). We never return whether an email exists —
 * the response is a generic "allowed" flag only.
 */
export const preSignupCheck = createServerFn({ method: "POST" })
  .inputValidator((input: { email: string; turnstileToken?: string | null }) => {
    if (!input?.email || typeof input.email !== "string") throw new Error("email required");
    return { email: input.email, turnstileToken: input.turnstileToken ?? null };
  })
  .handler(async ({ data }) => {
    const email = normalizeEmail(data.email);
    if (!email || email.length > 320) return { allowed: false, reason: "invalid" as const };

    // Bot check FIRST — before touching the DB. Fails closed.
    const { verifyTurnstile } = await import("./turnstile.server");
    const captcha = await verifyTurnstile(data.turnstileToken);
    if (!captcha.ok) {
      return { allowed: false, reason: "captcha_failed" as const };
    }

    const emailHash = hashEmail(email);
    const ip = (() => {
      try { return getRequestIP({ xForwardedFor: true }) ?? "unknown"; } catch { return "unknown"; }
    })();
    const userAgent = (() => {
      try { return getRequestHeader("user-agent") ?? null; } catch { return null; }
    })();

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: allowed, error: rlErr } = await supabaseAdmin.rpc("check_signup_rate_limit", {
      _ip: ip,
      _email_hash: emailHash,
    });

    if (rlErr) {
      // Fail CLOSED on RPC error — safer to block temporarily than let an attacker
      // bypass rate limits by causing infra hiccups.
      console.error("[signup-audit] rate-limit rpc failed", rlErr);
      return { allowed: false, reason: "service_unavailable" as const };
    }

    if (allowed === false) {
      await supabaseAdmin.from("signup_attempts").insert({
        email_normalized: email,
        email_hash: emailHash,
        ip_address: ip,
        user_agent: userAgent,
        outcome: "rate_limited",
      });
      return { allowed: false, reason: "rate_limited" as const };
    }

    return { allowed: true };
  });

/**
 * Log the outcome of a signup attempt (called after supabase.auth.signUp).
 * outcome: 'created' | 'duplicate' | 'error'
 */
export const logSignupOutcome = createServerFn({ method: "POST" })
  .inputValidator((input: { email: string; outcome: "created" | "duplicate" | "error"; errorCode?: string }) => {
    if (!input?.email) throw new Error("email required");
    if (!["created", "duplicate", "error"].includes(input.outcome)) throw new Error("bad outcome");
    return input;
  })
  .handler(async ({ data }) => {
    const email = normalizeEmail(data.email);
    const emailHash = hashEmail(email);
    const ip = (() => {
      try { return getRequestIP({ xForwardedFor: true }) ?? "unknown"; } catch { return "unknown"; }
    })();
    const userAgent = (() => {
      try { return getRequestHeader("user-agent") ?? null; } catch { return null; }
    })();

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("signup_attempts").insert({
      email_normalized: email,
      email_hash: emailHash,
      ip_address: ip,
      user_agent: userAgent,
      outcome: data.outcome,
      metadata: data.errorCode ? { errorCode: data.errorCode } : {},
    });
    return { ok: true };
  });
