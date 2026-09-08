import { supabase } from "@/integrations/supabase/client";
import { getMfaStatus } from "@/lib/mfa.functions";

/**
 * Server-authoritative MFA requirement check. The AAL is read from signed
 * JWT claims on the server; the factor list comes from the Supabase admin
 * API. The browser SDK is only used here to detect "is there a session at
 * all" before making the RPC call.
 *
 * This eliminates the class of bug where the browser's `mfa.listFactors()`
 * returns stale/empty data right after signInWithPassword and the client
 * concludes "no 2FA needed" for a user who actually has TOTP enabled.
 */
export async function getMfaRequirement() {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return {
      authenticated: false,
      user: null,
      stepUpRequired: false,
      currentLevel: "aal1",
      verifiedTotpCount: 0,
      statusUnknown: false,
      accountStatus: "active",
      accountRestricted: false,
    };
  }

  try {
    const status = await getMfaStatus();
    return {
      authenticated: true,
      user: userData.user,
      stepUpRequired: status.stepUpRequired,
      currentLevel: status.currentLevel,
      verifiedTotpCount: status.verifiedTotpCount,
      statusUnknown: status.statusUnknown,
      accountStatus: status.accountStatus ?? "active",
      accountRestricted: status.accountRestricted === true,
    };
  } catch (e) {
    // Server rejected the token or transient error. Fail closed:
    // treat as step-up-required so the /two-factor screen (or /auth
    // if truly unauthenticated) can sort it out. Never silently pass.
    console.error("[mfa-guard] server status failed:", e);
    return {
      authenticated: true,
      user: userData.user,
      stepUpRequired: true,
      currentLevel: "aal1",
      verifiedTotpCount: 0,
      statusUnknown: true,
      accountStatus: "unknown",
      accountRestricted: true,
    };
  }
}

export function sanitizeInternalRedirect(raw: string | null | undefined, fallback = "/app") {
  if (!raw) return null;
  try {
    if (!raw.startsWith("/") || raw.startsWith("//")) return fallback;
    const parsed = new URL(raw, window.location.origin);
    if (parsed.origin !== window.location.origin) return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}` || fallback;
  } catch {
    return fallback;
  }
}
