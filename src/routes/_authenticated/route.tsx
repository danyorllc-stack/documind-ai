import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { getMfaRequirement } from "@/lib/mfa-guard";
import { RouteLoader } from "@/components/ui/loading/RouteLoader";
import { supabase } from "@/integrations/supabase/client";

/**
 * Auth gate for the protected app subtree.
 * Also enforces MFA step-up: if the user has any verified TOTP factor but the
 * current session is still aal1 (fresh password login), send them to the
 * /two-factor challenge screen before any protected page renders.
 */
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const mfa = await getMfaRequirement();
    if (!mfa.authenticated) {
      throw redirect({ to: "/auth" });
    }

    if (mfa.accountRestricted) {
      await supabase.auth.signOut();
      throw redirect({ to: "/auth", search: { blocked: "suspended" } as any });
    }

    // Only enforce step-up when we're NOT already on the /two-factor page.
    if (location.pathname !== "/two-factor" && mfa.stepUpRequired) {
      throw redirect({
        to: "/two-factor",
        search: { redirect: location.href || "/app" },
      });
    }

    return { user: mfa.user };
  },
  component: () => <Outlet />,
  pendingComponent: RouteLoader,
  pendingMs: 200,
  pendingMinMs: 300,
});
