import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { motion } from "framer-motion";
import { Spinner } from "@/components/ui/loading/Spinner";
import logoUrl from "@/assets/logo.png";
import { ThemeToggle } from "@/components/theme/ThemeProvider";
import { preSignupCheck, logSignupOutcome } from "@/lib/signup-audit.functions";
import { validateSignupPassword } from "@/lib/password-validate.functions";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { PasswordChecklist, allPassed } from "@/components/auth/PasswordChecklist";
import { TurnstileWidget, TURNSTILE_ENABLED } from "@/components/auth/TurnstileWidget";
import { getMfaRequirement, sanitizeInternalRedirect } from "@/lib/mfa-guard";

const GENERIC_DUPLICATE_MSG =
  "An account with this email may already exist. Please sign in or reset your password.";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — DocuMind AI" },
      { name: "description", content: "Sign in to your DocuMind AI workspace." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [company, setCompany] = useState("");
  const [busy, setBusy] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    getMfaRequirement().then((mfa) => {
      if (cancelled || !mfa.authenticated) return;
      if (mfa.accountRestricted) {
        void supabase.auth.signOut();
        setErr("This account is currently suspended. Contact support if you believe this is a mistake.");
        return;
      }
      if (mfa.stepUpRequired) {
        navigate({ to: "/two-factor", search: { redirect: "/app" }, replace: true });
      } else {
        navigate({ to: "/app", replace: true });
      }
    });
    if (new URLSearchParams(window.location.search).get("blocked") === "suspended") {
      setErr("This account is currently suspended. Contact support if you believe this is a mistake.");
    }
    return () => { cancelled = true; };
  }, [navigate]);

  const runValidatePw = useServerFn(validateSignupPassword);


  const runPreSignupCheck = useServerFn(preSignupCheck);
  const runLogSignupOutcome = useServerFn(logSignupOutcome);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    setNotice(null);
    try {
      // Normalize email: trim + lowercase (case-insensitive comparison).
      const normalizedEmail = email.trim().toLowerCase();
      if (!normalizedEmail || normalizedEmail.length > 320) throw new Error("Please enter a valid email.");

      if (mode === "signup") {
        // Server-authoritative password validation (client checklist mirrors these rules for UX).
        const pwRes = await runValidatePw({ data: { password } });
        if (!pwRes.ok) throw new Error(pwRes.reason);

        // Server-side rate limit + audit + Turnstile verify BEFORE calling Supabase auth.
        const gate = await runPreSignupCheck({ data: { email: normalizedEmail, turnstileToken: captchaToken } });
        if (!gate.allowed) {
          if (gate.reason === "service_unavailable") {
            throw new Error("Signup is temporarily unavailable. Please try again in a moment.");
          }
          if (gate.reason === "captcha_failed") {
            setCaptchaToken(null);
            throw new Error("Bot check failed. Please refresh and try again.");
          }
          throw new Error("Too many signup attempts. Please wait a few minutes and try again.");
        }

        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/app`,
            data: { company_name: company.trim() || undefined },
          },
        });

        if (error) {
          const msg = (error.message || "").toLowerCase();
          const isDuplicate =
            msg.includes("already registered") ||
            msg.includes("already been registered") ||
            msg.includes("user already") ||
            msg.includes("duplicate");
          const isLeaked = msg.includes("pwned") || msg.includes("compromised") || msg.includes("leaked");
          await runLogSignupOutcome({
            data: { email: normalizedEmail, outcome: isDuplicate ? "duplicate" : "error", errorCode: error.code ?? undefined },
          }).catch(() => {});
          if (isDuplicate) throw new Error(GENERIC_DUPLICATE_MSG);
          if (isLeaked) throw new Error("This password has appeared in a known data breach. Please choose a different one.");
          throw error;
        }

        // Supabase quirk: if email already exists AND confirmations are on, signUp returns
        // no error but data.user has an empty identities array. Treat as duplicate.
        const looksLikeExisting =
          !data.session && data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0;
        if (looksLikeExisting) {
          await runLogSignupOutcome({ data: { email: normalizedEmail, outcome: "duplicate" } }).catch(() => {});
          setPassword("");
          setNotice(GENERIC_DUPLICATE_MSG);
          setMode("signin");
          return;
        }

        await runLogSignupOutcome({ data: { email: normalizedEmail, outcome: "created" } }).catch(() => {});

        if (!data.session) {
          setPassword("");
          setNotice(`Verification link sent to ${normalizedEmail}. Open your inbox and click the link to activate your account.`);
          setMode("signin");
          return;
        }
        navigate({ to: "/app" });
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
        if (error) throw error;
        const mfa = await getMfaRequirement();
        if (mfa.accountRestricted) {
          await supabase.auth.signOut();
          throw new Error("This account is currently suspended. Contact support if you believe this is a mistake.");
        }
        const redirect = sanitizeInternalRedirect(new URLSearchParams(window.location.search).get("redirect"), "/app") ?? "/app";
        if (mfa.stepUpRequired) {
          navigate({ to: "/two-factor", search: { redirect }, replace: true });
        } else {
          navigate({ to: redirect as "/app", replace: true });
        }
      }
    } catch (e: any) {
      setErr(e.message ?? String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) { setErr("Enter your email above, then click 'Forgot password'."); return; }
    setBusy(true); setErr(null); setNotice(null);
    try {
      await fetch("/api/public/forgot-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: normalizedEmail,
          turnstileToken: captchaToken,
          redirectTo: `${window.location.origin}/reset-password`,
        }),
      });
    } catch {
      // swallow — always show generic message
    } finally {
      setNotice("If an account exists for this email, a password reset link has been sent.");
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

        <>

        <h1 className="text-2xl font-semibold tracking-tight">
          {mode === "signin" ? "Welcome back" : "Create your workspace"}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {mode === "signin" ? "Sign in to your DocuMind workspace." : "Start building your custom AI knowledge base."}
        </p>

        <form onSubmit={submit} className="mt-6 space-y-3" noValidate>
          {mode === "signup" && (
            <div>
              <label htmlFor="auth-company" className="sr-only">Company name</label>
              <input
                id="auth-company"
                type="text"
                placeholder="Company name"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                className="w-full rounded-xl border border-foreground/10 bg-foreground/5 px-4 py-3 text-sm outline-none focus:border-[var(--violet)] focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          )}
          <div>
            <label htmlFor="auth-email" className="sr-only">Email address</label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={!!err}
              aria-describedby={err ? "auth-error" : undefined}
              className="w-full rounded-xl border border-foreground/10 bg-foreground/5 px-4 py-3 text-sm outline-none focus:border-[var(--violet)] focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          <div>
            <label htmlFor="auth-password" className="sr-only">Password</label>
            <PasswordInput
              id="auth-password"
              value={password}
              onChange={setPassword}
              placeholder={mode === "signup" ? "Password" : "Password"}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              required
              minLength={mode === "signup" ? 10 : 6}
            />
          </div>
          {mode === "signup" && <PasswordChecklist password={password} />}
          {mode === "signup" && (
            <div className="pt-1">
              <TurnstileWidget onToken={setCaptchaToken} theme="auto" />
            </div>
          )}
          {err && (
            <div
              id="auth-error"
              role="alert"
              aria-live="assertive"
              className="rounded-lg bg-destructive/20 px-3 py-2 text-xs text-destructive"
            >
              {err}
            </div>
          )}
          {notice && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-lg border border-emerald-600/40 bg-emerald-100 px-3 py-2 text-xs font-medium text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200"
            >
              {notice}
            </div>
          )}
          <button
            type="submit"
            disabled={busy || (mode === "signup" && (!allPassed(password) || (TURNSTILE_ENABLED && !captchaToken)))}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] py-3 text-sm font-semibold text-[var(--primary-foreground)] transition-all hover:glow-violet disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {busy && <Spinner size="sm" />}
            {mode === "signin" ? "Sign in" : "Create account"}
          </button>
        </form>

        <button
          onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setErr(null); setNotice(null); }}
          className="mt-6 w-full text-center text-xs text-muted-foreground hover:text-foreground"
        >
          {mode === "signin" ? "Don't have an account? Sign up" : "Already have an account? Sign in"}
        </button>
        {mode === "signin" && (
          <button
            type="button"
            onClick={handleForgotPassword}
            disabled={busy}
            className="mt-2 w-full text-center text-xs text-muted-foreground hover:text-foreground disabled:opacity-50"
          >
            Forgot password?
          </button>
        )}
          </>

      </motion.div>
      </div>

      <footer className="mt-8 w-full max-w-md border-t border-border/60 pt-4 text-center text-[11px] text-muted-foreground">
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          <Link to="/terms" className="hover:text-foreground">Terms</Link>
          <Link to="/privacy" className="hover:text-foreground">Privacy</Link>
          <Link to="/dpa" className="hover:text-foreground">DPA</Link>
          <Link to="/nda" className="hover:text-foreground">NDA</Link>
          <Link to="/security" className="hover:text-foreground">Security</Link>
        </div>
        <div className="mt-2">© {new Date().getFullYear()} DocuMind AI</div>
      </footer>
    </div>
  );
}

