import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { motion } from "framer-motion";
import { Loader2, ShieldCheck } from "lucide-react";
import logoUrl from "@/assets/logo.png";
import { ThemeToggle } from "@/components/theme/ThemeProvider";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { PasswordChecklist, allPassed } from "@/components/auth/PasswordChecklist";
import { validateSignupPassword } from "@/lib/password-validate.functions";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Reset password — DocuMind AI" },
      { name: "description", content: "Set a new password for your DocuMind AI account." },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: ResetPasswordPage,
});

type Stage = "checking" | "invalid" | "ready" | "success";

function ResetPasswordPage() {
  const [stage, setStage] = useState<Stage>("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const navigate = useNavigate();
  const runValidate = useServerFn(validateSignupPassword);

  // Supabase recovery links either put tokens in the URL hash (implicit flow)
  // or a `code` query param (PKCE). Supabase JS auto-detects the hash and
  // creates a recovery session. We wait for that + require an actual session
  // before allowing a password update.
  useEffect(() => {
    let cancelled = false;
    let unsub: { unsubscribe: () => void } | undefined;

    const check = async () => {
      const { data: sess } = await supabase.auth.getSession();
      if (cancelled) return;
      if (sess.session) {
        setStage("ready");
        return;
      }
      // Wait for onAuthStateChange PASSWORD_RECOVERY / SIGNED_IN event.
      const { data } = supabase.auth.onAuthStateChange((event, session) => {
        if (cancelled) return;
        if ((event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") && session) {
          setStage("ready");
        }
      });
      unsub = data.subscription;
      // Grace timeout — if still no session after 4s, mark link invalid/expired.
      setTimeout(() => {
        if (!cancelled) {
          setStage((s) => (s === "checking" ? "invalid" : s));
        }
      }, 4000);
    };
    check();
    return () => {
      cancelled = true;
      unsub?.unsubscribe();
    };
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (password !== confirm) { setErr("Passwords do not match."); return; }
    if (!allPassed(password)) { setErr("Password does not meet all requirements."); return; }
    setBusy(true);
    try {
      // Authoritative server-side validation (includes deny-list).
      const res = await runValidate({ data: { password } });
      if (!res.ok) throw new Error(res.reason);
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        const msg = (error.message || "").toLowerCase();
        // Supabase HIBP leaked-password check surfaces here.
        if (msg.includes("pwned") || msg.includes("compromised") || msg.includes("leaked")) {
          throw new Error("This password has appeared in a known data breach. Please choose a different one.");
        }
        throw error;
      }
      setStage("success");
      // Sign out so the user must re-authenticate with the new password.
      await supabase.auth.signOut();
      setTimeout(() => navigate({ to: "/auth" }), 2500);
    } catch (e: any) {
      setErr(e.message ?? String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-between p-6">
      <div className="absolute right-4 top-4 z-10"><ThemeToggle /></div>
      <div className="flex flex-1 w-full items-center justify-center">
        <motion.div
          initial={{ opacity: 0, y: 12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="glass-strong w-full max-w-md rounded-3xl p-6 sm:p-8"
        >
          <Link to="/" className="mb-6 flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl glow-violet overflow-hidden">
              <img src={logoUrl} alt="DocuMind AI" width={36} height={36} className="h-9 w-9 object-contain" />
            </div>
            <span className="text-sm font-semibold text-gradient">DocuMind AI</span>
          </Link>

          {stage === "checking" && (
            <div className="flex flex-col items-center gap-3 py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Verifying reset link…</p>
            </div>
          )}

          {stage === "invalid" && (
            <>
              <h1 className="text-2xl font-semibold tracking-tight">Link expired</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                This password reset link is invalid or has expired. Request a new one from the sign-in page.
              </p>
              <Link
                to="/auth"
                className="mt-6 inline-flex w-full items-center justify-center rounded-xl border border-border/60 bg-foreground/5 py-3 text-sm font-medium text-foreground hover:bg-foreground/10"
              >
                Back to sign in
              </Link>
            </>
          )}

          {stage === "ready" && (
            <>
              <h1 className="text-2xl font-semibold tracking-tight">Set a new password</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Choose a strong password you haven't used before.
              </p>
              <form onSubmit={submit} className="mt-6 space-y-3" noValidate>
                <div>
                  <label htmlFor="new-password" className="sr-only">New password</label>
                  <PasswordInput
                    id="new-password"
                    value={password}
                    onChange={setPassword}
                    placeholder="New password"
                    autoComplete="new-password"
                    required
                    minLength={10}
                  />
                </div>
                <PasswordChecklist password={password} />
                <div>
                  <label htmlFor="confirm-password" className="sr-only">Confirm new password</label>
                  <PasswordInput
                    id="confirm-password"
                    value={confirm}
                    onChange={setConfirm}
                    placeholder="Confirm new password"
                    autoComplete="new-password"
                    required
                    minLength={10}
                  />
                </div>
                {err && (
                  <div
                    role="alert"
                    aria-live="assertive"
                    className="rounded-lg bg-destructive/20 px-3 py-2 text-xs text-destructive"
                  >
                    {err}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={busy || !allPassed(password) || password !== confirm}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] py-3 text-sm font-semibold text-[var(--primary-foreground)] transition-all hover:glow-violet disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  Update password
                </button>
              </form>
            </>
          )}

          {stage === "success" && (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-500">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h1 className="text-xl font-semibold tracking-tight">Password updated</h1>
              <p className="text-sm text-muted-foreground">Redirecting to sign in…</p>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
