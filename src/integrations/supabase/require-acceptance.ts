// Composable middleware: runs requireSupabaseAuth first, then rejects the
// request when the signed-in user:
//   1. is suspended/restricted by a super-admin,
//   2. has any pending required legal documents, OR
//   3. has any verified TOTP factor but the current session is still aal1
//      (MFA step-up not completed).
//
// This is the SERVER-SIDE choke point: every protected server function that
// uses `requireSupabaseAuthAccepted` is automatically gated. A client that
// tampers with routing or calls a server fn directly with an aal1 bearer
// token still gets rejected — the AAL claim is signed in the JWT and the
// factor list is fetched via the admin client, both server-side.
import { createMiddleware } from "@tanstack/react-start";
import { requireSupabaseAuth } from "./auth-middleware";

export const requireSupabaseAuthActive = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ next, context }) => {
    const { userId } = context as any;

    // Account-state gate. This is the global server-side kill switch for
    // suspended/banned/locked accounts, so route tampering or direct server-fn
    // calls cannot bypass a suspension.
    const { supabaseAdmin } = await import("./client.server");
    const { data: accountState, error: accountErr } = await supabaseAdmin
      .from("user_account_state")
      .select("status")
      .eq("user_id", userId)
      .maybeSingle();
    if (accountErr) {
      console.error("[account] state check failed:", accountErr);
      throw new Error("Account status check failed");
    }
    if (accountState?.status && accountState.status !== "active") {
      const err = new Error("ACCOUNT_RESTRICTED");
      (err as any).code = "ACCOUNT_RESTRICTED";
      throw err;
    }

    return next();
  });

export const requireSupabaseAuthAccepted = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuthActive])
  .server(async ({ next, context }) => {
    const { supabase, userId, claims } = context as any;

    // 1. Legal acceptance gate.
    const { data, error } = await supabase.rpc("user_has_accepted_all");
    if (error) {
      console.error("[legal] acceptance check failed:", error);
      throw new Error("Legal acceptance check failed");
    }
    if (data !== true) {
      const err = new Error("LEGAL_ACCEPTANCE_REQUIRED");
      (err as any).code = "LEGAL_ACCEPTANCE_REQUIRED";
      throw err;
    }

    // 2. MFA step-up gate. If the user has enrolled TOTP, the session MUST
    //    be at aal2 for any protected operation — read or write.
    const aal = claims?.aal ?? "aal1";
    if (aal !== "aal2") {
      const { supabaseAdmin } = await import("./client.server");
      const { data: userData, error: uErr } = await supabaseAdmin.auth.admin.getUserById(userId);
      if (uErr) {
        console.error("[mfa] admin lookup failed:", uErr);
        // Fail closed — better to force step-up than silently allow.
        const err = new Error("MFA_STEP_UP_REQUIRED");
        (err as any).code = "MFA_STEP_UP_REQUIRED";
        throw err;
      }
      const verified = (userData?.user?.factors ?? []).filter(
        (f: any) => f.status === "verified" && f.factor_type === "totp",
      );
      if (verified.length > 0) {
        const err = new Error("MFA_STEP_UP_REQUIRED");
        (err as any).code = "MFA_STEP_UP_REQUIRED";
        throw err;
      }
    }

    return next();
  });
