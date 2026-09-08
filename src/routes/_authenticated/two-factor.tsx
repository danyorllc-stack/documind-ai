import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Shield, ShieldCheck, ShieldOff, ArrowLeft, Copy, Check, KeyRound, Download, LogOut, AlertTriangle } from "lucide-react";
import { generateRecoveryCodes, useRecoveryCode, countRecoveryCodes } from "@/lib/mfa.functions";
import { SkeletonList } from "@/components/ui/loading/SectionSkeleton";
import { Spinner } from "@/components/ui/loading/Spinner";

export const Route = createFileRoute("/_authenticated/two-factor")({
  head: () => ({
    meta: [
      { title: "Security — DocuMind AI" },
      { name: "description", content: "Manage two-factor authentication for your account." },
    ],
  }),
  component: SecurityPage,
});

type Factor = { id: string; friendly_name?: string | null; status: string; factor_type: string };

function SecurityPage() {
  const [factors, setFactors] = useState<Factor[]>([]);
  const [loading, setLoading] = useState(true);
  const [enrolling, setEnrolling] = useState(false);
  const [qr, setQr] = useState<{ factorId: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [aal, setAal] = useState<string | null>(null);
  const [nextAal, setNextAal] = useState<string | null>(null);
  const [stepUpCode, setStepUpCode] = useState("");
  const [redirectPath, setRedirectPath] = useState<string | null>(null);
  const [stepUpMode, setStepUpMode] = useState<"totp" | "recovery">("totp");
  const [recoveryInput, setRecoveryInput] = useState("");
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [recoveryCount, setRecoveryCount] = useState<number | null>(null);
  const [freshRecoveryCodes, setFreshRecoveryCodes] = useState<string[] | null>(null);
  const [ackSaved, setAckSaved] = useState(false);

  const runGenerateCodes = useServerFn(generateRecoveryCodes);
  const runUseRecovery = useServerFn(useRecoveryCode);
  const runCountCodes = useServerFn(countRecoveryCodes);
  const navigate = useNavigate();

  const refresh = async () => {
    setLoading(true);
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (!error && data) {
      setFactors((data.totp ?? []) as Factor[]);
    }
    const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    setAal(aalData?.currentLevel ?? null);
    setNextAal(aalData?.nextLevel ?? null);
    try {
      const c = await runCountCodes({});
      setRecoveryCount(c.remaining);
    } catch {
      setRecoveryCount(null);
    }
    setLoading(false);
  };

  useEffect(() => {
    refresh();
    if (typeof window !== "undefined") {
      const r = new URLSearchParams(window.location.search).get("redirect");
      if (r && r.startsWith("/")) setRedirectPath(r);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stepUpVerify = async () => {
    const factor = factors.find((f) => f.status === "verified");
    if (!factor) return;
    setBusy(true); setErr(null);
    const { data: chal, error: chalErr } = await supabase.auth.mfa.challenge({ factorId: factor.id });
    if (chalErr || !chal) { setErr(chalErr?.message ?? "Challenge failed"); setBusy(false); return; }
    const { error } = await supabase.auth.mfa.verify({ factorId: factor.id, challengeId: chal.id, code: stepUpCode });
    if (error) { setErr(error.message); setBusy(false); return; }
    setStepUpCode("");
    setBusy(false);
    if (redirectPath) {
      window.location.href = redirectPath;
    } else {
      await refresh();
      setMsg("Verified — session elevated.");
    }
  };

  const stepUpWithRecovery = async () => {
    setBusy(true); setErr(null);
    try {
      await runUseRecovery({ data: { code: recoveryInput } });
      // All factors unenrolled server-side. Refresh session so AAL claims update.
      await supabase.auth.refreshSession();
      setRecoveryInput("");
      // Do NOT auto-redirect: user must re-enroll (or explicitly continue without 2FA).
      // Clearing redirectPath prevents accidental jump-back that skips re-enrollment.
      setRedirectPath(null);
      setMsg("Recovery code accepted. Your authenticator app has been removed. Please enable 2FA again below to protect your account.");
      await refresh();
    } catch (e: any) {
      setErr(e?.message ?? "Recovery failed");
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut({ scope: "global" });
    navigate({ to: "/auth", replace: true });
  };


  const startEnroll = async () => {
    setErr(null); setMsg(null); setEnrolling(true);
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `TOTP ${new Date().toLocaleDateString()}` });
    if (error) { setErr(error.message); setEnrolling(false); return; }
    setQr({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  };

  const verifyEnroll = async () => {
    if (!qr) return;
    setBusy(true); setErr(null);
    const { data: chal, error: chalErr } = await supabase.auth.mfa.challenge({ factorId: qr.factorId });
    if (chalErr || !chal) { setErr(chalErr?.message ?? "Challenge failed"); setBusy(false); return; }
    const { error } = await supabase.auth.mfa.verify({ factorId: qr.factorId, challengeId: chal.id, code });
    if (error) { setErr(error.message); setBusy(false); return; }

    // Now at aal2 — generate recovery codes and show them once.
    try {
      const res = await runGenerateCodes({});
      setFreshRecoveryCodes(res.codes);
    } catch (e: any) {
      console.error(e);
      // Non-fatal: 2FA is on, user can generate codes later.
    }
    setMsg("Two-factor authentication enabled successfully.");
    setQr(null); setCode(""); setEnrolling(false); setBusy(false);
    await refresh();
  };

  const cancelEnroll = async () => {
    if (qr) await supabase.auth.mfa.unenroll({ factorId: qr.factorId });
    setQr(null); setCode(""); setEnrolling(false); setErr(null);
  };

  const removeFactor = async (id: string) => {
    if (!confirm("Remove this authenticator? You will lose 2FA protection.")) return;
    setBusy(true); setErr(null);
    const { error } = await supabase.auth.mfa.unenroll({ factorId: id });
    if (error) setErr(error.message);
    else setMsg("Authenticator removed.");
    setBusy(false);
    await refresh();
  };

  const regenerateRecovery = async () => {
    if (!confirm("Generate new recovery codes? Your old codes will stop working immediately.")) return;
    setBusy(true); setErr(null);
    try {
      const res = await runGenerateCodes({});
      setFreshRecoveryCodes(res.codes);
      setAckSaved(false);
      await refresh();
    } catch (e: any) {
      setErr(e?.message ?? "Could not regenerate");
    } finally {
      setBusy(false);
    }
  };

  const copySecret = async () => {
    if (!qr) return;
    try {
      await navigator.clipboard.writeText(qr.secret);
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2000);
    } catch { /* noop */ }
  };

  const downloadCodes = () => {
    if (!freshRecoveryCodes) return;
    const blob = new Blob(
      [
        `DocuMind AI — Recovery codes\nGenerated: ${new Date().toISOString()}\n\n` +
          freshRecoveryCodes.join("\n") +
          `\n\nEach code can be used once if you lose access to your authenticator app.\nKeep this file somewhere safe.\n`,
      ],
      { type: "text/plain" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "documind-recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  const verified = factors.filter((f) => f.status === "verified");
  const hasMfa = verified.length > 0;
  const stepUpRequired = hasMfa && aal === "aal1" && nextAal === "aal2";

  return (
    <div className="min-h-dvh px-4 py-8 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-2xl">
        {!stepUpRequired && (
          <Link to="/app" className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Back to dashboard
          </Link>
        )}

        <div className="mb-8 flex items-center gap-3">
          <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${hasMfa ? "bg-emerald-500/15 text-emerald-400" : "bg-foreground/5 text-muted-foreground"}`}>
            {hasMfa ? <ShieldCheck className="h-6 w-6" /> : <Shield className="h-6 w-6" />}
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight">Account Security</h1>
            <p className="text-sm text-muted-foreground">Two-factor authentication (2FA) using Google Authenticator.</p>
          </div>
        </div>

        {msg && <div className="mb-4 rounded-xl bg-emerald-500/15 px-4 py-3 text-sm text-emerald-300">{msg}</div>}
        {err && <div className="mb-4 rounded-xl bg-destructive/15 px-4 py-3 text-sm text-destructive">{err}</div>}

        {!loading && stepUpRequired && (
          <section className="glass-strong mb-6 rounded-3xl border border-amber-400/30 p-6">
            <h2 className="text-base font-semibold text-amber-300">Verification required</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {redirectPath
                ? "This account has two-factor authentication enabled. Enter your 6-digit code to continue."
                : "Enter a 6-digit code from your authenticator app to elevate this session."}
            </p>

            <div className="mt-4 flex gap-1 rounded-xl border border-foreground/10 bg-foreground/5 p-1 text-xs">
              <button
                onClick={() => { setStepUpMode("totp"); setErr(null); }}
                className={`flex-1 rounded-lg px-3 py-2 font-medium transition ${stepUpMode === "totp" ? "bg-foreground/10 text-foreground" : "text-muted-foreground hover:text-foreground"}`}
              >
                Authenticator code
              </button>
              <button
                onClick={() => { setStepUpMode("recovery"); setErr(null); }}
                className={`flex-1 rounded-lg px-3 py-2 font-medium transition ${stepUpMode === "recovery" ? "bg-foreground/10 text-foreground" : "text-muted-foreground hover:text-foreground"}`}
              >
                Recovery code
              </button>
            </div>

            {stepUpMode === "totp" ? (
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={stepUpCode}
                  onChange={(e) => setStepUpCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="123456"
                  className="flex-1 rounded-xl border border-foreground/10 bg-foreground/5 px-4 py-3 text-center font-mono text-lg tracking-widest outline-none focus:border-[var(--violet)]"
                  autoComplete="one-time-code"
                />
                <button
                  onClick={stepUpVerify}
                  disabled={busy || stepUpCode.length !== 6}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] px-4 py-3 text-sm font-semibold text-[var(--primary-foreground)] disabled:opacity-50"
                >
                  {busy && <Spinner size="sm" />}
                  Verify
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-2">
                <p className="text-[11px] text-muted-foreground">
                  {recoveryCount === 0
                    ? "You have no recovery codes on file for this account. If you cannot access your authenticator, sign out and contact support."
                    : recoveryCount !== null
                      ? `You have ${recoveryCount} recovery code${recoveryCount === 1 ? "" : "s"} left. Using one removes your current authenticator so you can set up a new one.`
                      : "A recovery code will remove your current authenticator so you can set up a new one."}
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={recoveryInput}
                    onChange={(e) => setRecoveryInput(e.target.value.toUpperCase())}
                    placeholder="XXXXX-XXXXX"
                    className="flex-1 rounded-xl border border-foreground/10 bg-foreground/5 px-4 py-3 text-center font-mono tracking-widest outline-none focus:border-[var(--violet)]"
                    autoComplete="off"
                    disabled={recoveryCount === 0}
                  />
                  <button
                    onClick={stepUpWithRecovery}
                    disabled={busy || recoveryInput.trim().length < 8 || recoveryCount === 0}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-foreground/10 bg-foreground/5 px-4 py-3 text-sm font-semibold hover:bg-foreground/10 disabled:opacity-50"
                  >
                    {busy && <Spinner size="sm" />}
                    <KeyRound className="h-4 w-4" /> Use code
                  </button>
                </div>
              </div>
            )}

            <div className="mt-5 flex items-center justify-between border-t border-foreground/10 pt-4">
              <p className="text-[11px] text-muted-foreground">
                Locked out? Sign out and reach us to recover your account.
              </p>
              <button
                onClick={signOut}
                className="inline-flex items-center gap-1.5 rounded-lg border border-foreground/10 px-3 py-1.5 text-xs text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign out
              </button>
            </div>
          </section>
        )}


        {/* One-time recovery codes display */}
        {freshRecoveryCodes && (
          <section className="glass-strong mb-6 rounded-3xl border border-emerald-400/30 p-6">
            <h2 className="text-base font-semibold text-emerald-300">Save your recovery codes</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Store these in a password manager or print them. Each code works once if you lose your authenticator. <strong>You will not see them again.</strong>
            </p>
            <div className="mt-4 grid grid-cols-1 gap-2 rounded-2xl border border-foreground/10 bg-foreground/[0.06] p-4 font-mono text-sm sm:grid-cols-2">
              {freshRecoveryCodes.map((c) => (
                <div key={c} className="rounded-md bg-foreground/5 px-3 py-2 text-center tracking-widest">{c}</div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                onClick={downloadCodes}
                className="inline-flex items-center gap-2 rounded-xl border border-foreground/10 bg-foreground/5 px-3 py-2 text-xs hover:bg-foreground/10"
              >
                <Download className="h-3.5 w-3.5" /> Download .txt
              </button>
              <button
                onClick={async () => {
                  try { await navigator.clipboard.writeText(freshRecoveryCodes.join("\n")); } catch { /* noop */ }
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-foreground/10 bg-foreground/5 px-3 py-2 text-xs hover:bg-foreground/10"
              >
                <Copy className="h-3.5 w-3.5" /> Copy all
              </button>
            </div>
            <label className="mt-4 flex items-start gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={ackSaved}
                onChange={(e) => setAckSaved(e.target.checked)}
                className="mt-0.5"
              />
              I have saved these codes somewhere safe.
            </label>
            <button
              onClick={() => setFreshRecoveryCodes(null)}
              disabled={!ackSaved}
              className="mt-3 rounded-xl bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] px-4 py-2 text-sm font-semibold text-[var(--primary-foreground)] disabled:opacity-50"
            >
              Done
            </button>
          </section>
        )}

        {/* Legacy warning: 2FA enabled but no recovery codes on file */}
        {hasMfa && !stepUpRequired && !freshRecoveryCodes && recoveryCount === 0 && (
          <section className="glass-strong mb-6 rounded-3xl border border-amber-400/30 p-5">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-amber-200">No recovery codes on file</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  If you lose your authenticator app you'll be locked out. Generate a set of one-time backup codes now.
                </p>
                <button
                  onClick={regenerateRecovery}
                  disabled={busy || aal !== "aal2"}
                  className="mt-3 inline-flex items-center gap-2 rounded-xl bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] px-3 py-2 text-xs font-semibold text-[var(--primary-foreground)] disabled:opacity-50"
                  title={aal !== "aal2" ? "Verify with your 6-digit code first" : undefined}
                >
                  <KeyRound className="h-3.5 w-3.5" /> Generate recovery codes
                </button>
              </div>
            </div>
          </section>
        )}

        {!stepUpRequired && (
        <section className="glass-strong rounded-3xl p-6">

          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold">Two-Factor Authentication</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {hasMfa ? "2FA is active on your account." : "Protect your account with Google Authenticator."}
              </p>
            </div>
            <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${hasMfa ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}>
              {hasMfa ? "Enabled" : "Disabled"}
            </span>
          </div>

          {loading ? (
            <div className="mt-6">
              <SkeletonList rows={2} />
            </div>
          ) : (
            <>
              {verified.length > 0 && (
                <ul className="mt-6 space-y-2">
                  {verified.map((f) => (
                    <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-foreground/10 bg-foreground/5 px-4 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium">{f.friendly_name || "Authenticator app"}</div>
                          <div className="text-xs text-muted-foreground">TOTP · Verified</div>
                        </div>
                      </div>
                      <button
                        onClick={() => removeFactor(f.id)}
                        disabled={busy}
                        className="inline-flex items-center gap-1 rounded-lg border border-destructive/40 px-3 py-1.5 text-xs text-destructive hover:bg-destructive/10 disabled:opacity-50"
                      >
                        <ShieldOff className="h-3.5 w-3.5" /> Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {!enrolling && !qr && (
                <button
                  onClick={startEnroll}
                  className="mt-6 rounded-xl bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] px-4 py-2.5 text-sm font-semibold text-[var(--primary-foreground)] hover:glow-violet"
                >
                  {hasMfa ? "Add another authenticator" : "Enable 2FA"}
                </button>
              )}

              {qr && (
                <div className="mt-6 space-y-5 rounded-2xl border border-foreground/10 bg-foreground/5 p-4 sm:p-5">
                  <div>
                    <h3 className="text-sm font-semibold">Step 1 · Add to your authenticator app</h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Scan the QR code, <em>or</em> enter the setup key manually if you can't scan.
                    </p>

                    <div className="mt-4 grid gap-4 sm:grid-cols-[auto,1fr] sm:items-start">
                      <div className="flex justify-center rounded-xl bg-white p-3 sm:p-4">
                        <img src={qr.qr} alt="TOTP QR code" width={180} height={180} className="h-40 w-40 sm:h-44 sm:w-44" />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Setup key</label>
                        <div className="mt-1 flex items-stretch overflow-hidden rounded-lg border border-foreground/10 bg-foreground/[0.06]">
                          <code className="flex-1 break-all px-3 py-2 font-mono text-[12px] leading-relaxed">
                            {qr.secret}
                          </code>
                          <button
                            type="button"
                            onClick={copySecret}
                            className="flex items-center gap-1 border-l border-foreground/10 px-3 text-xs text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
                            aria-label="Copy setup key"
                          >
                            {copiedSecret ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                        <p className="mt-2 text-[11px] text-muted-foreground">
                          Time-based (TOTP) · 6 digits · 30 seconds. Use Google Authenticator.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold">Step 2 · Enter the 6-digit code</h3>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                      placeholder="123456"
                      className="mt-2 w-full rounded-xl border border-foreground/10 bg-foreground/5 px-4 py-3 text-center font-mono text-lg tracking-widest outline-none focus:border-[var(--violet)]"
                      autoComplete="one-time-code"
                    />
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      onClick={verifyEnroll}
                      disabled={busy || code.length !== 6}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] py-2.5 text-sm font-semibold text-[var(--primary-foreground)] disabled:opacity-50"
                    >
                      {busy && <Spinner size="sm" />}
                      Verify & enable
                    </button>
                    <button
                      onClick={cancelEnroll}
                      disabled={busy}
                      className="rounded-xl border border-foreground/10 px-4 py-2.5 text-sm hover:bg-foreground/5"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
        )}

        {/* Recovery codes management */}
        {hasMfa && !stepUpRequired && (
          <section className="glass-strong mt-6 rounded-3xl p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-semibold">Recovery codes</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Single-use backup codes for when you lose access to your authenticator app.
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-foreground/5 px-3 py-1 text-xs text-muted-foreground">
                {recoveryCount === null ? "—" : `${recoveryCount} remaining`}
              </span>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                onClick={regenerateRecovery}
                disabled={busy || aal !== "aal2"}
                className="inline-flex items-center gap-2 rounded-xl border border-foreground/10 bg-foreground/5 px-3 py-2 text-xs hover:bg-foreground/10 disabled:opacity-50"
                title={aal !== "aal2" ? "Verify with your 6-digit code first to generate new codes" : undefined}
              >
                <KeyRound className="h-3.5 w-3.5" /> Generate new codes
              </button>
              {aal !== "aal2" && (
                <span className="text-[11px] text-muted-foreground">Requires a fresh 2FA verification.</span>
              )}
            </div>
          </section>
        )}

        <p className="mt-6 text-xs text-muted-foreground">
          Use Google Authenticator for the 6-digit code. Save your recovery codes — losing your device without them will lock you out.
        </p>
      </div>
    </div>
  );
}
