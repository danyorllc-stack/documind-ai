import { QueryClient, QueryCache, MutationCache } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

function isMfaStepUpError(err: unknown): boolean {
  if (!err) return false;
  const anyErr = err as { code?: string; message?: string };
  return (
    anyErr.code === "MFA_STEP_UP_REQUIRED" ||
    (typeof anyErr.message === "string" && anyErr.message.includes("MFA_STEP_UP_REQUIRED"))
  );
}

function isAccountRestrictedError(err: unknown): boolean {
  if (!err) return false;
  const anyErr = err as { code?: string; message?: string };
  return (
    anyErr.code === "ACCOUNT_RESTRICTED" ||
    anyErr.code === "ACCOUNT_SUSPENDED" ||
    (typeof anyErr.message === "string" &&
      (anyErr.message.includes("ACCOUNT_RESTRICTED") || anyErr.message.includes("ACCOUNT_SUSPENDED")))
  );
}

function handleMfaRedirect(err: unknown) {
  if (typeof window === "undefined") return;
  if (!isMfaStepUpError(err)) return;
  const current = window.location.pathname + window.location.search;
  if (window.location.pathname === "/two-factor") return;
  const redirect = encodeURIComponent(current);
  window.location.href = `/two-factor?redirect=${redirect}`;
}

function handleAccountRestricted(err: unknown, queryClient: QueryClient) {
  if (typeof window === "undefined") return;
  if (!isAccountRestrictedError(err)) return;
  void queryClient.cancelQueries();
  queryClient.clear();
  void import("./integrations/supabase/client").then(({ supabase }) => supabase.auth.signOut()).finally(() => {
    if (window.location.pathname !== "/auth") {
      window.location.href = "/auth?blocked=suspended";
    }
  });
}

function isUnauthorizedError(err: unknown): boolean {
  if (!err) return false;
  const msg = (err as { message?: string }).message;
  return typeof msg === "string" && msg.startsWith("Unauthorized");
}

function handleUnauthorized(err: unknown, queryClient: QueryClient) {
  if (typeof window === "undefined") return;
  if (!isUnauthorizedError(err)) return;
  const p = window.location.pathname;
  if (p === "/auth" || p === "/" || p.startsWith("/reset-password") || p.startsWith("/widget")) return;
  void queryClient.cancelQueries();
  queryClient.clear();
  void import("./integrations/supabase/client")
    .then(({ supabase }) => supabase.auth.signOut())
    .finally(() => {
      const redirect = encodeURIComponent(p + window.location.search);
      window.location.href = `/auth?redirect=${redirect}`;
    });
}

export const getRouter = () => {
  let queryClient: QueryClient;
  const onProtectedError = (err: unknown) => {
    handleMfaRedirect(err);
    handleAccountRestricted(err, queryClient);
    handleUnauthorized(err, queryClient);
  };

  queryClient = new QueryClient({
    queryCache: new QueryCache({ onError: onProtectedError }),
    mutationCache: new MutationCache({ onError: onProtectedError }),
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
  });

  return router;
};
