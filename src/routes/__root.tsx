import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, useRef, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { RouteProgress } from "../components/loading/RouteProgress";

function NotFoundComponent() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-6xl font-bold text-foreground sm:text-7xl">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

const appContentSecurityPolicy =
  "default-src 'self'; " +
  `script-src 'self' 'unsafe-inline'${import.meta.env.DEV ? " 'unsafe-eval'" : ""} https://challenges.cloudflare.com https://*.lovable.app https://*.lovableproject.com; ` +
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
  "font-src 'self' data: https://fonts.gstatic.com; " +
  "img-src 'self' data: blob: https:; " +
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://challenges.cloudflare.com https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://*.lovable.app https://*.lovableproject.com; " +
  "frame-src 'self' https://challenges.cloudflare.com; " +
  "media-src 'self' blob: https:; " +
  "object-src 'none'; " +
  "base-uri 'self'; " +
  "form-action 'self'; " +
  "frame-ancestors 'self';";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "DocuMind AI — Turn Your Docs into an Expert AI Agent" },
      { name: "description", content: "Independent RAG knowledge-system build for document ingestion, retrieval, citations, and embeddable AI assistance." },
      { name: "author", content: "Muhammad Daniyal" },
      { property: "og:site_name", content: "DocuMind AI" },
      { property: "og:title", content: "DocuMind AI — Turn Your Docs into an Expert AI Agent" },
      { property: "og:description", content: "B2B knowledge-base chatbots trained on your own PDFs. Upload documents, tune the AI, embed the widget — go live in minutes." },
      { property: "og:type", content: "website" },
      { property: "og:image", content: "https://documind.agenticcore.tech/og-image.jpg" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "DocuMind AI — Turn Your Docs into an Expert AI Agent" },
      { name: "twitter:description", content: "B2B knowledge-base chatbots trained on your own PDFs. Upload documents, tune the AI, embed the widget — go live in minutes." },
      { name: "twitter:image", content: "https://documind.agenticcore.tech/og-image.jpg" },
      // Security headers (meta http-equiv for defense-in-depth; edge/CDN
      // headers remain authoritative). HSTS and X-Frame-Options only work
      // as real response headers, so we don't shadow them here. CSP is
      // conservative but permissive enough for the widget iframe surface
      // and Turnstile.
      { httpEquiv: "Content-Security-Policy", content: appContentSecurityPolicy },
      { httpEquiv: "X-Content-Type-Options", content: "nosniff" },
      { name: "referrer", content: "strict-origin-when-cross-origin" },
      { httpEquiv: "Permissions-Policy", content: "geolocation=(), camera=(), microphone=(self), payment=(), usb=()" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Geist:wght@300;400;500;600;700&family=Geist+Mono:wght@400;500;600&display=swap",
      },
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

import { ThemeProvider, useTheme } from "../components/theme/ThemeProvider";
import { GalaxyBackground } from "../components/galaxy/GalaxyBackground";

function GalaxyLayer() {
  const { theme } = useTheme();
  // Use router state (available on both SSR and client) instead of window.location
  // to avoid a hydration mismatch: the server would render <GalaxyBackground /> while
  // the client would return null on /widget/* paths, causing React to complain.
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (pathname.startsWith("/widget/")) return null;
  return <GalaxyBackground variant={theme} />;
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  // Keep a ref to the unsubscribe function so the cleanup closure can always
  // reach it even when the dynamic import resolves after the effect has already
  // been scheduled for teardown.
  const unsubRef = useRef<(() => void) | null>(null);

  // One-shot Sentry init — no-op if VITE_SENTRY_DSN is not set, so this is
  // safe to ship before the DSN exists. When the DSN is added later, no code
  // change is required; a redeploy is enough.
  useEffect(() => {
    import("../lib/sentry").then(({ initSentry }) => initSentry()).catch(() => { /* noop */ });
  }, []);

  useEffect(() => {
    let active = true;
    import("../integrations/supabase/client").then(({ supabase }) => {
      if (!active) return; // component unmounted before import resolved — skip
      const { data: sub } = supabase.auth.onAuthStateChange((event) => {
        if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
          router.invalidate();
          if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
        }
      });
      // Store the unsubscribe fn so the cleanup below can call it regardless
      // of whether it runs before or after this .then() resolves.
      unsubRef.current = () => sub.subscription.unsubscribe();
    });

    return () => {
      active = false;
      // Unsubscribe if the import has already resolved; otherwise the flag
      // above ensures we skip subscribing entirely.
      unsubRef.current?.();
      unsubRef.current = null;
    };
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <GalaxyLayer />
        <RouteProgress />
        {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
        <Outlet />
      </ThemeProvider>
    </QueryClientProvider>
  );
}
