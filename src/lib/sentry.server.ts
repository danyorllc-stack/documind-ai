// Minimal Sentry reporter for Cloudflare Workers.
// Posts directly to Sentry's envelope endpoint via fetch — no SDK needed
// (the official @sentry/node SDK isn't Worker-compatible).
//
// Requires SENTRY_DSN env var. If absent, all reports are no-ops (safe locally).
// Fails open — Sentry outage never breaks the request path.
//
// Docs: https://develop.sentry.dev/sdk/envelopes/

type SentryContext = {
  route?: string;
  workspaceId?: string | null;
  userId?: string | null;
  tags?: Record<string, string>;
  extra?: Record<string, unknown>;
};

type ParsedDsn = { host: string; projectId: string; publicKey: string; protocol: string };

let cachedDsn: ParsedDsn | null | undefined;

function parseDsn(): ParsedDsn | null {
  if (cachedDsn !== undefined) return cachedDsn;
  const raw = process.env.SENTRY_DSN;
  if (!raw) return (cachedDsn = null);
  try {
    // Format: https://<publicKey>@<host>/<projectId>
    const u = new URL(raw);
    const projectId = u.pathname.replace(/^\//, "").split("/").pop() ?? "";
    const publicKey = u.username;
    if (!projectId || !publicKey) return (cachedDsn = null);
    return (cachedDsn = { host: u.host, projectId, publicKey, protocol: u.protocol.replace(":", "") });
  } catch {
    return (cachedDsn = null);
  }
}

function serializeError(err: unknown): { type: string; value: string; stacktrace?: unknown } {
  if (err instanceof Error) {
    const frames = (err.stack ?? "")
      .split("\n")
      .slice(1, 30)
      .map((line) => ({ filename: line.trim() }));
    return {
      type: err.name || "Error",
      value: err.message || String(err),
      stacktrace: frames.length ? { frames } : undefined,
    };
  }
  return { type: "Error", value: typeof err === "string" ? err : JSON.stringify(err) };
}

/**
 * Report an error to Sentry. Non-blocking — returns immediately if DSN unset.
 * Never throws.
 */
export async function reportServerError(err: unknown, ctx: SentryContext = {}): Promise<void> {
  const dsn = parseDsn();
  if (!dsn) return;

  try {
    const eventId = crypto.randomUUID().replace(/-/g, "");
    const timestamp = new Date().toISOString();
    const exception = serializeError(err);

    const event = {
      event_id: eventId,
      timestamp,
      platform: "javascript",
      level: "error",
      environment: process.env.NODE_ENV || "production",
      server_name: "cloudflare-worker",
      transaction: ctx.route,
      user: ctx.userId ? { id: ctx.userId } : undefined,
      tags: {
        ...(ctx.tags ?? {}),
        ...(ctx.workspaceId ? { workspace_id: ctx.workspaceId } : {}),
      },
      extra: ctx.extra,
      exception: { values: [exception] },
    };

    const envelopeHeader = JSON.stringify({ event_id: eventId, sent_at: timestamp, dsn: process.env.SENTRY_DSN });
    const itemHeader = JSON.stringify({ type: "event" });
    const itemPayload = JSON.stringify(event);
    const body = `${envelopeHeader}\n${itemHeader}\n${itemPayload}`;

    const url = `${dsn.protocol}://${dsn.host}/api/${dsn.projectId}/envelope/?sentry_key=${dsn.publicKey}&sentry_version=7`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/x-sentry-envelope" },
      body,
      signal: controller.signal,
    }).catch(() => undefined);
    clearTimeout(timeout);
  } catch {
    // Never let telemetry break the request.
  }
}
