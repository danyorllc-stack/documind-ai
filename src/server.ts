import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

const SECURITY_HEADERS: Record<string, string> = {
  "X-Frame-Options": "SAMEORIGIN",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(self), geolocation=(), payment=()",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
  "Cross-Origin-Opener-Policy": "same-origin",
};

// Widget surfaces get a relaxed but still non-empty header set. They MUST be
// iframable cross-origin, but they should still deny MIME sniffing and clamp
// referrers so widget keys don't leak via Referer.
const WIDGET_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Permissions-Policy": "camera=(), microphone=(self), geolocation=(), payment=()",
};

// App CSP: nonce-based strict-dynamic proved fragile because the streamed SSR
// bootstrap <script>window.$_TSR=…</script> isn't reliably rewritten by
// HTMLRewriter on every edge path — when the nonce was missing, the whole app
// crashed. We keep the important protections (no 'unsafe-eval', explicit
// connect/frame/img allowlists, object-src 'none', frame-ancestors 'self')
// and allow 'unsafe-inline' for scripts so the SSR bootstrap and the
// dynamically-inserted Turnstile <script> both execute.
function allowsPreviewToolingEval(request: Request): boolean {
  const host = new URL(request.url).hostname;
  return import.meta.env.DEV || host === "localhost" || host.endsWith(".lovableproject.com");
}

function buildAppCsp(request: Request): string {
  const scriptEvalSource = allowsPreviewToolingEval(request) ? " 'unsafe-eval'" : "";
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${scriptEvalSource} https://challenges.cloudflare.com`,
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' data: blob: https://*.supabase.co https://*.supabase.in https://*.r2.dev https://*.lovable.dev https://*.lovable.app https://*.gravatar.com https://lh3.googleusercontent.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "connect-src 'self' https://*.supabase.co https://*.supabase.in wss://*.supabase.co https://ai.gateway.lovable.dev https://api.lovable.dev https://challenges.cloudflare.com https://*.sentry.io https://*.ingest.sentry.io",
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "child-src 'self' https://challenges.cloudflare.com",
    "frame-src 'self' https://challenges.cloudflare.com",
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    "upgrade-insecure-requests",
  ].join("; ");
}

function withSecurityHeaders(response: Response, request: Request): Response {
  const url = new URL(request.url);
  const isEmbeddable =
    url.pathname.startsWith("/api/public/") ||
    url.pathname === "/widget.js" ||
    url.pathname.startsWith("/widget/");

  const ct = response.headers.get("content-type") ?? "";
  const isHtml = ct.includes("text/html");

  const headers = new Headers(response.headers);
  const table = isEmbeddable ? WIDGET_HEADERS : SECURITY_HEADERS;
  for (const [k, v] of Object.entries(table)) {
    if (!headers.has(k)) headers.set(k, v);
  }

  if (!isEmbeddable && isHtml && !headers.has("Content-Security-Policy")) {
    headers.set("Content-Security-Policy", buildAppCsp(request));
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      const normalized = await normalizeCatastrophicSsrResponse(response);
      return withSecurityHeaders(normalized, request);
    } catch (error) {
      console.error(error);
      return withSecurityHeaders(
        new Response(renderErrorPage(), {
          status: 500,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
        request,
      );
    }
  },
};

