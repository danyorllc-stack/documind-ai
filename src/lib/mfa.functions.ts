import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireSupabaseAuthActive } from "@/integrations/supabase/require-acceptance";
import { z } from "zod";
import { createHash, randomBytes } from "crypto";

/**
 * Server-authoritative MFA status. The client route guard MUST call this
 * instead of running `supabase.auth.mfa.*` in the browser — the browser
 * SDK can race (list-factors returns empty right after signInWithPassword)
 * and a client-side "no MFA" decision would let a user with 2FA enabled
 * skip the challenge screen. Here the AAL comes from signed JWT claims
 * and the factor list from the admin API.
 */
export const getMfaStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { userId, claims } = context as any;
    const currentLevel: string = claims?.aal ?? "aal1";
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: accountState, error: accountError } = await supabaseAdmin
      .from("user_account_state")
      .select("status")
      .eq("user_id", userId)
      .maybeSingle();
    if (accountError) {
      return {
        hasMfa: true,
        currentLevel,
        stepUpRequired: true,
        verifiedTotpCount: 0,
        statusUnknown: true,
        accountStatus: "unknown",
        accountRestricted: true,
      };
    }
    const accountStatus = (accountState?.status as string | undefined) ?? "active";
    if (accountStatus !== "active") {
      return {
        hasMfa: false,
        currentLevel,
        stepUpRequired: false,
        verifiedTotpCount: 0,
        statusUnknown: false,
        accountStatus,
        accountRestricted: true,
      };
    }
    const { data: userData, error } = await supabaseAdmin.auth.admin.getUserById(userId);
    if (error) {
      // Fail closed: assume step-up needed.
      return {
        hasMfa: true,
        currentLevel,
        stepUpRequired: true,
        verifiedTotpCount: 0,
        statusUnknown: true,
        accountStatus,
        accountRestricted: false,
      };
    }
    const verified = (userData?.user?.factors ?? []).filter(
      (f: any) => f.status === "verified" && f.factor_type === "totp",
    );
    const hasMfa = verified.length > 0;
    const stepUpRequired = hasMfa && currentLevel !== "aal2";
    return {
      hasMfa,
      currentLevel,
      stepUpRequired,
      verifiedTotpCount: verified.length,
      statusUnknown: false,
      accountStatus,
      accountRestricted: false,
    };
  });




/**
 * MFA recovery codes.
 *
 * - generateRecoveryCodes: requires aal2 (user has just verified TOTP).
 *   Wipes any existing codes for the user and issues 10 fresh single-use codes.
 *   Plaintext codes are returned ONCE and never stored.
 * - useRecoveryCode: caller is signed in at aal1 (post-password login, MFA
 *   challenge not completed). Validates a code, marks it used, and admin-
 *   unenrolls all TOTP factors so the user can proceed on aal1 and re-enroll.
 * - countRecoveryCodes: how many unused codes remain (for UI hints).
 */

const CODE_GROUPS = 2; // "XXXXX-XXXXX"
const CODE_GROUP_LEN = 5;
const CODE_COUNT = 10;

function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

function normalize(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function generateOne(): string {
  // ~26 bits per 5-char group from 32-char alphabet (Crockford-ish, no ambiguous)
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(CODE_GROUPS * CODE_GROUP_LEN);
  let out = "";
  for (let g = 0; g < CODE_GROUPS; g++) {
    for (let i = 0; i < CODE_GROUP_LEN; i++) {
      out += alphabet[bytes[g * CODE_GROUP_LEN + i] % alphabet.length];
    }
    if (g < CODE_GROUPS - 1) out += "-";
  }
  return out;
}

export const generateRecoveryCodes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuthActive])
  .handler(async ({ context }) => {
    const { userId, claims } = context as any;
    const aal = claims?.aal ?? "aal1";
    if (aal !== "aal2") {
      throw new Error("Verify with your authenticator app first, then generate recovery codes.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Wipe existing codes so old printouts stop working.
    await supabaseAdmin.from("mfa_recovery_codes").delete().eq("user_id", userId);

    const plaintext: string[] = [];
    const rows: { user_id: string; code_hash: string }[] = [];
    const seen = new Set<string>();
    while (plaintext.length < CODE_COUNT) {
      const code = generateOne();
      if (seen.has(code)) continue;
      seen.add(code);
      plaintext.push(code);
      rows.push({ user_id: userId, code_hash: sha256(code) });
    }

    const { error } = await supabaseAdmin.from("mfa_recovery_codes").insert(rows);
    if (error) {
      console.error("[mfa] insert recovery codes:", error);
      throw new Error("Could not generate recovery codes");
    }
    return { codes: plaintext };
  });

export const countRecoveryCodes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuthActive])
  .handler(async ({ context }) => {
    const { supabase, userId } = context as any;
    const { count, error } = await supabase
      .from("mfa_recovery_codes")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .is("used_at", null);
    if (error) return { remaining: 0 };
    return { remaining: count ?? 0 };
  });

/**
 * Fixed-window rate limiter on recovery-code attempts.
 * 10 attempts per 15 minutes per user. Uses existing rate_limit_buckets table.
 */
async function hitRecoveryRateLimit(admin: any, userId: string) {
  const WINDOW_MIN = 15;
  const MAX = 10;
  const now = new Date();
  const windowStart = new Date(Math.floor(now.getTime() / (WINDOW_MIN * 60_000)) * (WINDOW_MIN * 60_000));
  const bucketKey = `mfa_recovery:${userId}`;
  const { data: existing } = await admin
    .from("rate_limit_buckets")
    .select("count, window_start")
    .eq("bucket_key", bucketKey)
    .maybeSingle();
  if (existing && new Date(existing.window_start).getTime() === windowStart.getTime()) {
    if (existing.count >= MAX) {
      throw new Error("Too many recovery attempts. Please wait 15 minutes.");
    }
    await admin
      .from("rate_limit_buckets")
      .update({ count: existing.count + 1 })
      .eq("bucket_key", bucketKey);
  } else {
    await admin
      .from("rate_limit_buckets")
      .upsert({ bucket_key: bucketKey, window_start: windowStart.toISOString(), count: 1 });
  }
}

export const useRecoveryCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuthActive])
  .inputValidator((d: unknown) => z.object({ code: z.string().min(6).max(32) }).parse(d))
  .handler(async ({ data, context }) => {
    const { userId } = context as any;
    const normalized = normalize(data.code);
    if (normalized.length < 8) throw new Error("Invalid recovery code");
    const hyphenated = normalized.length === CODE_GROUPS * CODE_GROUP_LEN
      ? `${normalized.slice(0, CODE_GROUP_LEN)}-${normalized.slice(CODE_GROUP_LEN)}`
      : normalized;

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await hitRecoveryRateLimit(supabaseAdmin, userId);

    const candidates = [sha256(normalized), sha256(hyphenated)];
    const { data: match, error: findErr } = await supabaseAdmin
      .from("mfa_recovery_codes")
      .select("id, used_at")
      .eq("user_id", userId)
      .in("code_hash", candidates)
      .is("used_at", null)
      .limit(1)
      .maybeSingle();

    if (findErr) {
      console.error("[mfa] recovery lookup:", findErr);
      throw new Error("Recovery failed");
    }
    if (!match) throw new Error("Invalid or already-used recovery code");

    const { error: markErr } = await supabaseAdmin
      .from("mfa_recovery_codes")
      .update({ used_at: new Date().toISOString() })
      .eq("id", match.id);
    if (markErr) {
      console.error("[mfa] mark used:", markErr);
      throw new Error("Recovery failed");
    }

    // Admin-unenroll ALL MFA factors so the user can sign in on aal1 and re-enroll.
    const { data: userData } = await supabaseAdmin.auth.admin.getUserById(userId);
    const factors = userData?.user?.factors ?? [];
    let removed = 0;
    for (const f of factors) {
      try {
        const adminAny = supabaseAdmin.auth.admin as any;
        await adminAny.mfa.deleteFactor({ userId, id: (f as any).id });
        removed++;
      } catch (e) {
        console.error("[mfa] deleteFactor:", e);
      }
    }

    // Wipe any remaining recovery codes so a compromised list can't be reused.
    await supabaseAdmin.from("mfa_recovery_codes").delete().eq("user_id", userId);

    return { ok: true, removed };
  });

