import { createClient } from "@supabase/supabase-js";

// NOTE (F-8): CORS is intentionally `*` because widgets embed on unknown
// customer sites. Per-widget origin enforcement happens inside originAllowed()
// against `allowed_origins` stored on the widget row. Administrators who add
// `*` to their widget allowlist are effectively opting into wildcard access —
// widget-settings UI warns operators before allowing that value.
export const WIDGET_CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type",
  "Vary": "Origin",
  // F-6: security response headers on public widget endpoints
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Cross-Origin-Resource-Policy": "cross-origin",
};

/**
 * Dynamic CORS: after originAllowed() verifies the request origin against the
 * widget's `allowed_origins`, echo that exact origin instead of "*". Falls
 * back to WIDGET_CORS (`*`) when the origin is missing or not verified.
 * Widget endpoints carry no cookies so `*` is safe, but echoing the verified
 * origin lets browsers enforce a stricter response-origin boundary.
 */
export function widgetCors(
  request?: Request,
  allowed?: string[] | null,
): Record<string, string> {
  if (!request) return { ...WIDGET_CORS };
  const origin = request.headers.get("origin");
  if (!origin) return { ...WIDGET_CORS };
  if (allowed && originAllowed(request, allowed)) {
    return { ...WIDGET_CORS, "Access-Control-Allow-Origin": origin };
  }
  return { ...WIDGET_CORS };
}

/**
 * F-2 helper: cheap regex-based PII detector. Used to gate the answer cache so
 * one visitor's PII never bleeds into another visitor's response. Detects:
 *   - Email addresses
 *   - Phone number-like sequences (10+ digits with separators)
 *   - Credit-card-shaped 13-19 digit runs
 *   - Long numeric identifiers (SSN, IBAN fragments, order IDs)
 *   - Bearer/API-key-looking secrets
 */
const PII_PATTERNS: RegExp[] = [
  /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/,             // email
  /\b(?:\d[ -]?){13,19}\b/,                    // card-like
  /(?:\+?\d[\d\s().-]{8,}\d)/,                 // phone-like
  /\b\d{3}-\d{2}-\d{4}\b/,                     // US SSN
  /\b[A-Z]{2}\d{2}[A-Z0-9]{10,30}\b/,          // IBAN-like
  /\b(?:sk|pk|Bearer|Basic)[_\- ][A-Za-z0-9+/=_-]{16,}\b/, // tokens
];
export function containsPii(text: string): boolean {
  if (!text) return false;
  return PII_PATTERNS.some((re) => re.test(text));
}

export function getWidgetPublicClient() {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// Basic IPv4/IPv6 shape check — rejects garbage that shouldn't feed a rate-limit key.
const IPV4_RE = /^(?:(?:25[0-5]|2[0-4]\d|[01]?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d?\d)$/;
const IPV6_RE = /^[0-9a-f:]{2,45}$/i;
function looksLikeIp(v: string): boolean {
  return IPV4_RE.test(v) || (IPV6_RE.test(v) && v.includes(":"));
}

// Log misconfiguration once per worker to avoid flooding.
let _missingCfIpLogged = false;

/**
 * Extract the visitor IP with a defensive precedence:
 *   1. cf-connecting-ip (Cloudflare edge; only source we trust in prod)
 *   2. In local dev (SANDBOX/no CF), fall back to the LEFTMOST value of
 *      x-forwarded-for so rate-limiting still works during testing.
 *   3. Otherwise return a stable sentinel ("unknown") — the rate limiter
 *      then buckets all unknowns together, which fails CLOSED (harsh) rather
 *      than opening a per-request bypass.
 *
 * Never trusts client-supplied headers when running behind Cloudflare in prod.
 */
export function clientIp(request: Request): string {
  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp && looksLikeIp(cfIp)) return cfIp;

  // In production on Cloudflare, cf-connecting-ip MUST be present. If it's
  // missing we're either not behind CF (misconfig) or someone is stripping it.
  // Log once and fall through to the guarded fallback.
  const isProd = process.env.NODE_ENV === "production";
  if (isProd && !_missingCfIpLogged) {
    _missingCfIpLogged = true;
    console.warn("[clientIp] cf-connecting-ip missing in production — check Cloudflare routing");
  }

  if (!isProd) {
    // Local dev / preview: trust leftmost XFF entry so `bun dev` works.
    const xff = request.headers.get("x-forwarded-for");
    if (xff) {
      const first = xff.split(",")[0]?.trim();
      if (first && looksLikeIp(first)) return first;
    }
    // H3 exposes the raw remote address in dev via `x-real-ip` sometimes.
    const real = request.headers.get("x-real-ip")?.trim();
    if (real && looksLikeIp(real)) return real;
  }

  return "unknown";
}

/**
 * Cloudflare Workers terminate the isolate as soon as the response stream
 * closes. Anything unresolved at that point (Slack alerts, lead extraction,
 * usage accounting) is DROPPED. This helper awaits a batch of best-effort
 * promises before the caller closes the response, so critical bookkeeping
 * (billing, webhook delivery marks, escalation records) always completes.
 *
 * Failures are logged but never re-thrown — a background failure must never
 * poison the user-visible response.
 */
export async function flushBackground(
  label: string,
  tasks: Promise<unknown>[],
): Promise<void> {
  if (tasks.length === 0) return;
  const results = await Promise.allSettled(tasks);
  for (const r of results) {
    if (r.status === "rejected") {
      console.error(`[bg:${label}]`, r.reason instanceof Error ? r.reason.message : r.reason);
    }
  }
}

/**
 * Same-origin requests are always allowed. Cross-origin requires an entry in
 * `allowed`. If `allowed` is empty/null, cross-origin is denied (H2 fix).
 */
export function originAllowed(request: Request, allowed: string[] | null | undefined): boolean {
  const origin = request.headers.get("origin");
  const hostHeader = (request.headers.get("x-forwarded-host") || request.headers.get("host") || "").toLowerCase().split(":")[0];
  let reqHost = "";
  try {
    reqHost = new URL(request.url).hostname.toLowerCase();
  } catch { /* ignore */ }

  let originHost = "";
  if (origin) {
    try { originHost = new URL(origin).hostname.toLowerCase(); } catch { return false; }
  } else {
    // No Origin header (server-to-server, curl). Deny unless explicitly allowed by "*".
    return !!allowed?.some((r) => r.trim() === "*");
  }

  // Same-origin: match either the parsed request URL host OR the public Host header
  // (proxied deployments often expose an internal host on request.url).
  if (originHost && (originHost === reqHost || originHost === hostHeader)) return true;

  const list = (allowed ?? []).map((r) => r.trim().toLowerCase()).filter(Boolean);
  if (list.length === 0) return false; // default deny cross-origin

  return list.some((r) => {
    if (r === "*") return true;
    const rule = r.replace(/^https?:\/\//, "").replace(/\/$/, "");
    if (rule.startsWith("*.")) {
      const base = rule.slice(2);
      return originHost === base || originHost.endsWith("." + base);
    }
    return originHost === rule;
  });
}

/**
 * Blocks SSRF: allow only http(s), reject private/loopback/link-local hosts.
 */
function isPrivateIPv4(a: number, b: number): boolean {
  if (a === 0) return true;
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local (AWS/GCP metadata)
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // multicast + reserved
  return false;
}

// Decode integer / hex / octal IP encodings that attackers use to bypass naive
// dotted-quad filters (e.g. 2130706433, 0x7f000001, 017700000001 = 127.0.0.1).
function decodeObscureIPv4(host: string): [number, number, number, number] | null {
  const parts = host.split(".");
  const nums: number[] = [];
  for (const p of parts) {
    if (!/^[0-9a-fx]+$/i.test(p)) return null;
    let n: number;
    if (/^0x/i.test(p)) n = parseInt(p, 16);
    else if (/^0\d+$/.test(p)) n = parseInt(p, 8);
    else n = parseInt(p, 10);
    if (!Number.isFinite(n) || n < 0) return null;
    nums.push(n);
  }
  // Single integer form: 2130706433 → 127.0.0.1
  if (nums.length === 1) {
    const n = nums[0];
    if (n < 0 || n > 0xffffffff) return null;
    return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  }
  if (nums.length === 4 && nums.every((n) => n >= 0 && n <= 255)) {
    return [nums[0], nums[1], nums[2], nums[3]];
  }
  return null;
}

export function isSafePublicUrl(raw: string): boolean {
  let u: URL;
  try { u = new URL(raw); } catch { return false; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return false;
  // Block URL-embedded credentials (user:pass@host) — often used in phishing/SSRF chains
  if (u.username || u.password) return false;
  const host = u.hostname.toLowerCase();
  if (!host) return false;
  if (host === "localhost" || host === "0.0.0.0" || host.endsWith(".localhost")) return false;
  // Block known metadata/internal hostnames and DNS-to-IP helper domains
  if (
    host === "metadata.google.internal" ||
    host === "metadata.gcp.internal" ||
    host.endsWith(".nip.io") ||
    host.endsWith(".sslip.io") ||
    host.endsWith(".xip.io") ||
    host.startsWith("169.254.169.254.") ||
    host.startsWith("127.0.0.1.")
  ) {
    return false;
  }
  // IPv6 loopback / link-local / ULA
  if (
    host === "::1" ||
    host === "0:0:0:0:0:0:0:1" ||
    host === "0000:0000:0000:0000:0000:0000:0000:0001" ||
    host.startsWith("fc") ||
    host.startsWith("fd") ||
    host.startsWith("fe80")
  ) {
    return false;
  }
  // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1)
  if (host.startsWith("::ffff:")) {
    const mapped = host.slice(7);
    const mm = mapped.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (!mm) return false;
    if (isPrivateIPv4(parseInt(mm[1]), parseInt(mm[2]))) return false;
  }
  // IPv4 in any encoding (dotted quad, integer, hex, octal, mixed)
  const decoded = decodeObscureIPv4(host);
  if (decoded) {
    if (isPrivateIPv4(decoded[0], decoded[1])) return false;
  }
  return true;
}

/**
 * Domain allowlist check. Called AFTER isSafePublicUrl().
 * - If `allowed` is null/empty → allow (backward-compatible; SSRF guard still applies).
 * - Otherwise the URL hostname MUST match one of the allowed entries.
 *   Supports exact hostnames ("hooks.slack.com") and wildcard subdomains ("*.mycompany.com").
 */
export function isWebhookDomainAllowed(rawUrl: string, allowed: string[] | null | undefined): boolean {
  const list = (allowed ?? [])
    .map((d) => d.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, ""))
    .filter(Boolean);
  if (list.length === 0) return true;
  let host = "";
  try { host = new URL(rawUrl).hostname.toLowerCase(); } catch { return false; }
  return list.some((rule) => {
    if (rule.startsWith("*.")) {
      const base = rule.slice(2);
      return host === base || host.endsWith("." + base);
    }
    return host === rule;
  });
}

/**
 * SSRF-safe fetch: outbound requests to user-supplied URLs must go through this,
 * NOT raw fetch(). Enforces:
 *   - isSafePublicUrl() on the initial URL
 *   - redirect: "manual" so a 3xx to a private IP cannot bypass the check
 *   - 10s timeout to prevent slow-loris DoS against our worker
 * DNS rebinding (attacker's DNS flips public→private between check and connect)
 * is NOT mitigated here — Cloudflare Workers do not expose the resolved IP.
 * Use only over public HTTPS endpoints; never as an internal service client.
 */
export async function safeOutboundFetch(url: string, init: RequestInit = {}): Promise<Response> {
  if (!isSafePublicUrl(url)) throw new Error("URL blocked by SSRF guard");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    return await fetch(url, { ...init, redirect: "manual", signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// -----------------------------------------------------------------------------
// Circuit breaker around check_widget_rate_limit RPC.
//
// If the DB is briefly unavailable or the RPC throws, the limiter must FAIL
// CLOSED (reject the request) — never fall open, or an outage becomes an
// abuse amplifier. After 5 consecutive failures we skip the RPC entirely for
// 30 seconds and reject inline; this both protects the DB from a thundering
// retry storm and gives Sentry a single loud signal instead of one per call.
// -----------------------------------------------------------------------------
const RL_FAILURE_THRESHOLD = 5;
const RL_COOLDOWN_MS = 30_000;
let _rlFailures = 0;
let _rlCooldownUntil = 0;

export async function checkRateLimit(
  supabaseAdmin: any,
  widgetKey: string,
  ip: string,
): Promise<boolean> {
  const now = Date.now();
  if (now < _rlCooldownUntil) {
    // Circuit OPEN — fail closed until cooldown expires.
    return false;
  }
  try {
    const { data, error } = await supabaseAdmin.rpc("check_widget_rate_limit", {
      _widget_key: widgetKey,
      _ip: ip,
    });
    if (error) {
      _rlFailures++;
      console.error("[rate-limit] rpc error", (error as any).message ?? error);
      // Best-effort Sentry ping — dynamic import so a Sentry outage never
      // bubbles up and the module still tree-shakes cleanly when unused.
      try {
        const { captureError } = await import("@/lib/sentry");
        captureError(error, { scope: "rate_limit_rpc" });
      } catch { /* noop */ }
      if (_rlFailures >= RL_FAILURE_THRESHOLD) {
        _rlCooldownUntil = now + RL_COOLDOWN_MS;
        _rlFailures = 0;
        console.warn("[rate-limit] circuit OPEN — failing closed for 30s");
      }
      return false;
    }
    _rlFailures = 0; // success → reset the trip counter
    return data === true;
  } catch (e) {
    _rlFailures++;
    console.error("[rate-limit] threw", e);
    try {
      const { captureError } = await import("@/lib/sentry");
      captureError(e, { scope: "rate_limit_throw" });
    } catch { /* noop */ }
    if (_rlFailures >= RL_FAILURE_THRESHOLD) {
      _rlCooldownUntil = now + RL_COOLDOWN_MS;
      _rlFailures = 0;
      console.warn("[rate-limit] circuit OPEN — failing closed for 30s");
    }
    return false;
  }
}

/**
 * Strip non-printable / bidi-override / invisible Unicode control characters
 * that can be abused to spoof text in ops UIs (Slack, escalation emails).
 * Keeps common whitespace (\t, \n, \r).
 */
export function stripUnicodeControls(input: string): string {
  if (!input) return input;
  return input
    // C0/C1 controls except \t \n \r
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, "")
    // Bidi overrides and isolates (RTL/LTR override attacks)
    .replace(/[\u202A-\u202E\u2066-\u2069]/g, "")
    // Zero-width chars often used to hide payloads
    .replace(/[\u200B-\u200F\u2028\u2029\uFEFF]/g, "");
}

/**
 * Neutralize Slack mrkdwn so visitor-controlled text cannot inject
 * `@channel`/`@here` pings, fake `<url|label>` links, or format spoofing.
 */
export function sanitizeSlackText(input: string): string {
  if (!input) return input;
  return stripUnicodeControls(input)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    // Break group-mention triggers so Slack will not render them
    .replace(/@(channel|here|everyone)/gi, "@\u200B$1");
}
