/**
 * Structured, PII-safe logger for server routes and functions.
 *
 * Whitelist model: only fields explicitly listed in ALLOWED_FIELDS are emitted.
 * Any string value is passed through a PII scrubber (emails, phones, cards,
 * long digit runs, bearer tokens) before being serialized.
 *
 * Usage:
 *   import { log } from "@/lib/logger";
 *   log.info("widget.chat", { widget_key, workspace_id, latency_ms });
 *   log.warn("rate_limit", { widget_key, ip, action: "denied" });
 *   log.error("rag.embed_failed", { widget_key, error_code: 502 });
 *
 * Design notes:
 * - Never accepts raw request/response objects, headers, or free-form messages.
 * - Consumers must pass a stable event name (dot.namespaced) + a structured
 *   context object. This keeps log volume searchable and prevents accidental
 *   PII leaks via `${req.body}` interpolation.
 * - Emits single-line JSON so Cloudflare / Sentry / Datadog can parse without
 *   a custom extractor.
 */

const ALLOWED_FIELDS = new Set<string>([
  // identifiers (safe: opaque UUIDs, workspace IDs, agent IDs)
  "widget_key", "workspace_id", "user_id", "agent_id", "session_id",
  "run_id", "log_id", "request_id",
  // counters / measurements
  "latency_ms", "duration_ms", "input_tokens", "output_tokens",
  "cost_cents", "chunks", "messages", "attempts",
  // safe categorical strings
  "action", "reason", "status", "method", "route", "scope",
  "provider", "model", "env", "region",
  // error metadata (never the raw stack / message)
  "error_code", "error_type", "error_kind",
  // truthy/false flags
  "cached", "escalated", "unanswered", "handoff", "rate_limited",
  // safe network shape (never full IP; use hashed / truncated upstream)
  "ip_hash", "origin_verified",
]);

const PII_SCRUB: RegExp[] = [
  /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g,             // email
  /\b(?:\d[ -]?){13,19}\b/g,                    // card-like
  /(?:\+?\d[\d\s().-]{8,}\d)/g,                 // phone-like
  /\b\d{3}-\d{2}-\d{4}\b/g,                     // US SSN
  /\b(?:sk|pk|Bearer|Basic)[_\- ][A-Za-z0-9+/=_-]{16,}\b/g, // tokens
];

function scrub(value: unknown): unknown {
  if (typeof value !== "string") return value;
  let out = value;
  for (const re of PII_SCRUB) out = out.replace(re, "[redacted]");
  // Truncate defensively — logs should be summaries, not payloads.
  return out.length > 512 ? out.slice(0, 509) + "..." : out;
}

function filter(ctx: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!ctx) return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(ctx)) {
    if (!ALLOWED_FIELDS.has(k)) continue; // drop silently — whitelist only
    if (v === undefined || v === null) continue;
    out[k] = scrub(v);
  }
  return out;
}

type Level = "info" | "warn" | "error";

function emit(level: Level, event: string, ctx?: Record<string, unknown>): void {
  const record = {
    ts: new Date().toISOString(),
    level,
    event,
    ...filter(ctx),
  };
  const line = JSON.stringify(record);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const log = {
  info: (event: string, ctx?: Record<string, unknown>) => emit("info", event, ctx),
  warn: (event: string, ctx?: Record<string, unknown>) => emit("warn", event, ctx),
  error: (event: string, ctx?: Record<string, unknown>) => emit("error", event, ctx),
};
