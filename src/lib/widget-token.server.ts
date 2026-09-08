/**
 * Signed short-lived widget bootstrap tokens.
 *
 * The widget page (`/widget/$key`) mints one of these at SSR time with the
 * WIDGET_TOKEN_SECRET env, and the widget JS sends it back on every
 * `/api/public/widget-chat` call in the `Authorization: Bearer <token>`
 * header. `/api/public/widget-chat` verifies signature + expiry + origin
 * before doing any work.
 *
 * Payload shape:
 *   { wid, origin, exp, nonce }
 *
 * Encoding: `<base64url(JSON payload)>.<base64url(HMAC-SHA256 sig)>`.
 * Signature is HMAC-SHA256 over the base64url payload string only —
 * NOT over the whole "payload.sig" string.
 *
 * Server-only. Do not import from browser code.
 */

// ---- base64url helpers (Web-Crypto friendly, no Buffer) ----
function b64uEncode(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64uDecode(s: string): Uint8Array {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  const norm = s.replace(/-/g, "+").replace(/_/g, "/") + pad;
  const bin = atob(norm);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function te(s: string): Uint8Array { return new TextEncoder().encode(s); }
function td(b: Uint8Array): string { return new TextDecoder().decode(b); }

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function getSecret(): string {
  const s = process.env.WIDGET_TOKEN_SECRET;
  if (!s) throw new Error("WIDGET_TOKEN_SECRET not configured");
  return s;
}

// Cache the imported key per-isolate — importKey is cheap but not free.
let _cachedKey: { secret: string; key: Promise<CryptoKey> } | null = null;
function getKey(): Promise<CryptoKey> {
  const secret = getSecret();
  if (_cachedKey && _cachedKey.secret === secret) return _cachedKey.key;
  const key = crypto.subtle.importKey(
    "raw", te(secret) as unknown as BufferSource, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"],
  );
  _cachedKey = { secret, key };
  return key;
}

export type WidgetTokenPayload = {
  /** widget_key issued this token was minted for */
  wid: string;
  /** Origin lock; "*" means unbound (still expires in 5-15 min) */
  origin: string;
  /** Expiry, epoch seconds */
  exp: number;
  /** Random nonce so two same-second mints diverge */
  nonce: string;
};

export type SignInput = {
  /** widget_key value from public.workspaces */
  workspaceKey: string;
  /** Request Origin header at mint time (locks token to that origin). null = "*". */
  origin?: string | null;
  /** Time-to-live in seconds. Default 300 (5m). Clamped 30s..1h. */
  ttlSec?: number;
};

export async function signWidgetToken(input: SignInput): Promise<string> {
  const ttl = Math.max(30, Math.min(input.ttlSec ?? 300, 60 * 60));
  const payload: WidgetTokenPayload = {
    wid: input.workspaceKey,
    origin: normalizeOrigin(input.origin) || "*",
    exp: Math.floor(Date.now() / 1000) + ttl,
    nonce: b64uEncode(crypto.getRandomValues(new Uint8Array(9))),
  };
  const body = b64uEncode(te(JSON.stringify(payload)));
  const key = await getKey();
  const sigBuf = await crypto.subtle.sign("HMAC", key, te(body) as unknown as BufferSource);
  return `${body}.${b64uEncode(new Uint8Array(sigBuf))}`;
}

export type VerifyResult =
  | { valid: true; payload: WidgetTokenPayload }
  | { valid: false; reason: VerifyFailReason };

export type VerifyFailReason =
  | "missing"
  | "malformed"
  | "no_secret"
  | "hmac_failed"
  | "bad_signature"
  | "bad_payload"
  | "expired"
  | "origin_mismatch";

function normalizeOrigin(o: string | null | undefined): string {
  if (!o) return "";
  try { return new URL(o).origin.toLowerCase(); }
  catch { return String(o).toLowerCase(); }
}

/**
 * Verify a token from Authorization: Bearer <token>.
 * `requestOrigin` should come from the incoming Request's `Origin` header.
 *
 * The `origin` claim in the payload MUST match the request origin unless it
 * is "*" (unbound token — still short-lived).
 */
export async function verifyWidgetToken(
  token: string | null | undefined,
  requestOrigin: string | null | undefined,
): Promise<VerifyResult> {
  if (!token || typeof token !== "string") return { valid: false, reason: "missing" };
  const dot = token.indexOf(".");
  if (dot <= 0 || dot === token.length - 1) return { valid: false, reason: "malformed" };
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);

  let key: CryptoKey;
  try { key = await getKey(); }
  catch { return { valid: false, reason: "no_secret" }; }

  let expectedSig: Uint8Array;
  try {
    const buf = await crypto.subtle.sign("HMAC", key, te(body) as unknown as BufferSource);
    expectedSig = new Uint8Array(buf);
  } catch { return { valid: false, reason: "hmac_failed" }; }

  let providedSig: Uint8Array;
  try { providedSig = b64uDecode(sig); }
  catch { return { valid: false, reason: "malformed" }; }

  if (!timingSafeEqual(expectedSig, providedSig)) return { valid: false, reason: "bad_signature" };

  let payload: WidgetTokenPayload;
  try { payload = JSON.parse(td(b64uDecode(body))); }
  catch { return { valid: false, reason: "bad_payload" }; }

  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== "number" || payload.exp < now) return { valid: false, reason: "expired" };

  if (payload.origin && payload.origin !== "*") {
    const req = normalizeOrigin(requestOrigin);
    if (!req || req !== payload.origin) return { valid: false, reason: "origin_mismatch" };
  }

  return { valid: true, payload };
}
