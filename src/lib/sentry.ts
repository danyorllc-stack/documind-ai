/**
 * Sentry init — GRACEFUL: does nothing when VITE_SENTRY_DSN is not set.
 * Never crash the app on Sentry init failure.
 */
import * as Sentry from "@sentry/react";

let initialized = false;

export function initSentry(): void {
  if (initialized) return;
  if (typeof window === "undefined") return;
  const dsn = (import.meta.env.VITE_SENTRY_DSN as string | undefined)?.trim();
  if (!dsn) return; // Silent no-op — deploy the DSN later without a code change.
  try {
    Sentry.init({
      dsn,
      tracesSampleRate: 0.1,
      replaysSessionSampleRate: 0,
      replaysOnErrorSampleRate: 1.0,
      environment: (import.meta.env.MODE as string) ?? "production",
    });
    initialized = true;
  } catch (err) {
    // Swallow — we don't want a broken DSN or bad SDK version to blank the UI.
    console.warn("[sentry] init failed", err);
  }
}

/** Best-effort capture. No-op unless init succeeded. */
export function captureError(err: unknown, tags?: Record<string, string>): void {
  if (!initialized) return;
  try {
    Sentry.captureException(err instanceof Error ? err : new Error(String(err)), { tags });
  } catch { /* noop */ }
}
