import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import logoUrl from "@/assets/logo.png";
import { ThemeToggle } from "@/components/theme/ThemeProvider";

export function LegalPage({
  title,
  subtitle,
  effective,
  children,
}: {
  title: string;
  subtitle?: string;
  effective: string;
  children: ReactNode;
}) {
  return (
    <div className="relative min-h-screen">
      <header className="sticky top-0 z-40 glass-subtle border-b border-foreground/5">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-4">
          <Link to="/" className="flex items-center gap-2">
            <img src={logoUrl} alt="DocuMind AI" width={32} height={32} className="h-8 w-8 object-contain" />
            <span className="text-sm font-semibold text-gradient">DocuMind AI</span>
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-12">
        <div className="mb-8">
          <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>}
          <p className="mt-3 text-xs text-muted-foreground">Effective: {effective}</p>
        </div>

        <article className="prose-legal space-y-6 text-sm leading-relaxed text-foreground/90">
          {children}
        </article>

        <div className="mt-16 flex flex-wrap gap-4 border-t border-foreground/10 pt-6 text-xs text-muted-foreground">
          <Link to="/privacy" className="hover:text-foreground">Privacy</Link>
          <Link to="/terms" className="hover:text-foreground">Terms</Link>
          <Link to="/dpa" className="hover:text-foreground">DPA</Link>
          <Link to="/security" className="hover:text-foreground">Security</Link>
          <Link to="/nda" className="hover:text-foreground">NDA</Link>
        </div>
      </main>
    </div>
  );
}

export function H2({ children }: { children: ReactNode }) {
  return <h2 className="mt-8 text-lg font-semibold text-foreground">{children}</h2>;
}

export function P({ children }: { children: ReactNode }) {
  return <p className="text-sm text-foreground/85">{children}</p>;
}

export function UL({ children }: { children: ReactNode }) {
  return <ul className="ml-5 list-disc space-y-1.5 text-sm text-foreground/85">{children}</ul>;
}

export function Note({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-foreground/10 bg-foreground/[0.03] p-4 text-xs text-muted-foreground">
      {children}
    </div>
  );
}
