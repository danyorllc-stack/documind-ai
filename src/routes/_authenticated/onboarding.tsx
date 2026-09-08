import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Loader2, ShieldCheck, FileText, ExternalLink, Check } from "lucide-react";
import { listPendingDocuments, acceptAllPendingDocuments } from "@/lib/legal.functions";
import { cn } from "@/lib/utils";
import logoUrl from "@/assets/logo.png";
import { ThemeToggle } from "@/components/theme/ThemeProvider";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/onboarding")({
  head: () => ({ meta: [{ title: "Accept required documents — DocuMind AI" }, { name: "robots", content: "noindex" }] }),
  component: OnboardingPage,
});

function OnboardingPage() {
  const navigate = useNavigate();
  const listFn = useServerFn(listPendingDocuments);
  const acceptFn = useServerFn(acceptAllPendingDocuments);

  // Wait until Supabase has finished parsing the recovery/confirmation hash
  // and the session is fully hydrated — otherwise the first server-fn call
  // races ahead of the bearer token and the page renders blank.
  const [sessionReady, setSessionReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      const { data } = await supabase.auth.getSession();
      if (!cancelled && data.session) {
        setSessionReady(true);
        // Strip the OAuth/confirmation hash from the URL so a manual refresh
        // doesn't re-trigger token parsing.
        if (window.location.hash.includes("access_token")) {
          window.history.replaceState(null, "", window.location.pathname + window.location.search);
        }
      }
    };
    check();
    const { data: sub } = supabase.auth.onAuthStateChange((_evt: string, session: unknown) => {
      if (!cancelled && session) setSessionReady(true);
    });
    return () => { cancelled = true; sub.subscription.unsubscribe(); };
  }, []);

  const q = useQuery({
    queryKey: ["pending-legal-docs"],
    queryFn: () => listFn(),
    enabled: sessionReady,
    staleTime: 0,
    retry: 2,
    retryDelay: (attempt) => Math.min(500 * 2 ** attempt, 2000),
    refetchOnWindowFocus: true, // multi-tab consistency
  });

  const [readAll, setReadAll] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // If nothing is pending, bounce to /app
  useEffect(() => {
    if (q.data && q.data.length === 0) {
      navigate({ to: "/app", replace: true });
    }
  }, [q.data, navigate]);

  // Block back/forward/refresh from bypassing while user has pending items
  useEffect(() => {
    const before = (e: BeforeUnloadEvent) => {
      if (!q.data || q.data.length === 0) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", before);
    return () => window.removeEventListener("beforeunload", before);
  }, [q.data]);

  const docs = q.data ?? [];
  const canContinue = readAll && confirmed && !busy && docs.length > 0;

  const submit = async () => {
    if (!canContinue) return;
    setBusy(true);
    setErr(null);
    try {
      await acceptFn();
      navigate({ to: "/app", replace: true });
    } catch (e: any) {
      setErr(e?.message ?? "Could not record acceptance. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col px-4 py-10">
      <div className="mx-auto w-full max-w-2xl flex-1">
        <div className="mb-6 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <img src={logoUrl} alt="" className="h-8 w-8" />
            <span className="text-sm font-semibold text-gradient">DocuMind AI</span>
          </div>
          <ThemeToggle />
        </div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="glass-strong rounded-3xl p-6 sm:p-8"
        >
          <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-[var(--violet)]">
            <ShieldCheck className="h-3.5 w-3.5" /> Required before you continue
          </div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Please review &amp; accept our legal documents
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            To use DocuMind AI you must read and accept the documents below.
            Tick each box to confirm you have read it, then confirm at the bottom.
          </p>

          {q.isLoading && (
            <div className="mt-8 flex items-center justify-center py-10 text-muted-foreground" role="status" aria-live="polite">
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              <span className="sr-only">Loading required documents…</span>
            </div>
          )}

          {q.error && (
            <div className="mt-6 rounded-lg bg-destructive/20 px-3 py-2 text-xs text-destructive" role="alert" aria-live="assertive">
              Could not load required documents. Please refresh.
            </div>
          )}

          {!q.isLoading && !q.error && (
            <>
              <div className="mt-6 rounded-2xl border border-foreground/10 bg-foreground/[0.03] p-4">
                <div className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                  Required documents ({docs.length})
                </div>
                <ul className="space-y-2">
                  {docs.map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-3 rounded-lg bg-foreground/[0.03] px-3 py-2">
                      <div className="flex min-w-0 items-center gap-2 text-sm">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--cyan)]" />
                        <Link
                          to={d.route as any}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="truncate font-medium text-[var(--cyan)] hover:underline"
                        >
                          {d.title}
                        </Link>
                        <span className="shrink-0 rounded-full bg-foreground/10 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                          v{d.version}
                        </span>
                      </div>
                      <Link
                        to={d.route as any}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground hover:text-[var(--cyan)]"
                      >
                        Open <ExternalLink className="h-3 w-3" />
                      </Link>
                    </li>
                  ))}
                </ul>

                <label
                  className={cn(
                    "mt-4 flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-all",
                    readAll
                      ? "border-[var(--violet)]/60 bg-[color-mix(in_oklab,var(--violet)_8%,transparent)]"
                      : "border-border bg-muted/30 hover:border-foreground/30",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setReadAll((v) => !v)}
                    role="checkbox"
                    aria-checked={readAll}
                    className={cn(
                      "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-all",
                      readAll
                        ? "border-[var(--violet)] bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] text-[var(--primary-foreground)]"
                        : "border-foreground/40 bg-background hover:border-foreground/70",
                    )}
                  >
                    {readAll && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                  </button>
                  <span className="text-sm">
                    I have read all {docs.length} documents listed above.
                  </span>
                </label>
              </div>

              <label
                className={cn(
                  "mt-4 flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-all",
                  confirmed
                    ? "border-emerald-500/60 bg-emerald-500/10"
                    : "border-border bg-muted/30 hover:border-foreground/30",
                )}
              >
                <button
                  type="button"
                  onClick={() => setConfirmed((v) => !v)}
                  role="checkbox"
                  aria-checked={confirmed}
                  className={cn(
                    "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-all",
                    confirmed
                      ? "border-emerald-500 bg-emerald-500 text-white"
                      : "border-foreground/40 bg-background hover:border-foreground/70",
                  )}
                >
                  {confirmed && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                </button>
                <span className="text-sm">
                  I confirm that I have read, understood, and agree to be legally bound by all {docs.length} documents listed above.
                </span>
              </label>

              {err && (
                <div className="mt-3 rounded-lg bg-destructive/20 px-3 py-2 text-xs text-destructive" role="alert" aria-live="assertive">
                  {err}
                </div>
              )}

              <button
                type="button"
                onClick={submit}
                disabled={!canContinue}
                className={cn(
                  "mt-5 flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition-all",
                  canContinue
                    ? "bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] text-[var(--primary-foreground)] hover:glow-violet"
                    : "cursor-not-allowed bg-foreground/10 text-muted-foreground",
                )}
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {busy ? "Recording acceptance…" : "Accept & Continue"}
              </button>

              <p className="mt-4 text-center text-[11px] text-muted-foreground">
                Your acceptance is recorded with a timestamp, IP address and browser user-agent for audit purposes.
              </p>
            </>
          )}
        </motion.div>
      </div>

      <footer className="mx-auto mt-10 w-full max-w-2xl border-t border-border/60 pt-4 text-center text-[11px] text-muted-foreground">
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          <Link to="/terms" target="_blank" className="hover:text-foreground">Terms</Link>
          <Link to="/privacy" target="_blank" className="hover:text-foreground">Privacy</Link>
          <Link to="/dpa" target="_blank" className="hover:text-foreground">DPA</Link>
          <Link to="/nda" target="_blank" className="hover:text-foreground">NDA</Link>
          <Link to="/security" target="_blank" className="hover:text-foreground">Security</Link>
        </div>
        <div className="mt-2">© {new Date().getFullYear()} DocuMind AI. All rights reserved.</div>
      </footer>
    </div>
  );
}

