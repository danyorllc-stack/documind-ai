import { createFileRoute, Link } from "@tanstack/react-router";
import { motion, useReducedMotion } from "framer-motion";
import {
  Sparkles, ArrowRight, Check, FileStack, UserPlus, TrendingDown, Shield, Zap, Globe,
  Upload, SlidersHorizontal, Code2, MessageSquare, BarChart3, Lock, Fingerprint,
  ChevronDown, Rocket, Star, Building2, Mail, Clock, Layers, Cpu,
} from "lucide-react";
import { useEffect, useState } from "react";
import logoUrl from "@/assets/logo.png";
import { ThemeToggle } from "@/components/theme/ThemeProvider";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "DocuMind AI — Turn Your Docs into an Expert AI Agent" },
      { name: "description", content: "B2B knowledge-base chatbots trained on your own PDFs. Upload documents, tune the AI, embed the widget — go live in minutes with page-perfect citations." },
      { property: "og:title", content: "DocuMind AI — Turn Your Docs into an Expert AI Agent" },
      { property: "og:description", content: "RAG knowledge-system demo with document ingestion, streaming answers, citations, workspace isolation, and embeddable widgets." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

function Landing() {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <Header />
      <main>
        <Hero />
        <StatsStrip />
        <Features />
        <LiveChatPreview />
        <BentoGrid />
        <HowItWorks />
        <Security />
        <FAQ />
        <EarlyAccess />
        <CTA />
      </main>
      <SiteFooter />
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   Header
   ─────────────────────────────────────────────────────────── */
function Header() {
  const [signedIn, setSignedIn] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    let alive = true;
    supabase.auth.getUser().then(({ data, error }) => {
      if (alive) setSignedIn(!error && !!data.user);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => setSignedIn(!!session));
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { alive = false; sub.subscription.unsubscribe(); window.removeEventListener("scroll", onScroll); };
  }, []);

  return (
    <header className={`sticky top-0 z-40 transition-all duration-300 ${scrolled ? "glass-strong border-b border-foreground/10" : "glass-subtle border-b border-transparent"}`}>
      <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:px-6 sm:py-4 md:grid-cols-[auto_1fr_auto]">
        <Link to="/" className="flex min-w-0 items-center gap-2.5">
          <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl overflow-hidden ring-brand float-slow">
            <img src={logoUrl} alt="DocuMind AI" width={40} height={40} className="h-10 w-10 object-contain" />
          </div>
          <div className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-sm font-semibold text-gradient-animated">DocuMind AI</span>
            <span className="hidden text-[9px] uppercase tracking-[0.18em] text-muted-foreground/70 sm:inline">independent build</span>
          </div>
        </Link>
        <nav className="hidden justify-center gap-7 text-sm text-muted-foreground md:flex">
          <a href="#features" className="hover:text-foreground transition-colors">Features</a>
          <a href="#how" className="hover:text-foreground transition-colors">How it works</a>
          <a href="#security" className="hover:text-foreground transition-colors">Security</a>
          <a href="#faq" className="hover:text-foreground transition-colors">FAQ</a>
          <a href="#early-access" className="hover:text-foreground transition-colors">Early access</a>
        </nav>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
          <ThemeToggle />
          {signedIn ? (
            <Link to="/app" className="group inline-flex items-center gap-1.5 rounded-xl bg-brand-gradient px-3 py-2 text-xs font-semibold text-primary-foreground transition-all hover:glow-violet hover:scale-[1.03] active:scale-[0.98] sm:px-4 sm:text-sm">
              Open dashboard
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
          ) : (
            <>
              <Link to="/auth" className="hidden sm:inline text-sm text-muted-foreground hover:text-foreground transition-colors">Sign in</Link>
              <Link to="/auth" className="group inline-flex items-center gap-1.5 rounded-xl bg-brand-gradient px-3 py-2 text-xs font-semibold text-primary-foreground transition-all hover:glow-violet hover:scale-[1.03] active:scale-[0.98] sm:px-4 sm:text-sm">
                Get started
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </>
          )}
        </div>
      </div>
      <nav className="flex gap-4 overflow-x-auto border-t border-foreground/5 px-4 py-2 text-xs text-muted-foreground md:hidden">
        <a href="#features" className="whitespace-nowrap hover:text-foreground">Features</a>
        <a href="#how" className="whitespace-nowrap hover:text-foreground">How it works</a>
        <a href="#security" className="whitespace-nowrap hover:text-foreground">Security</a>
        <a href="#faq" className="whitespace-nowrap hover:text-foreground">FAQ</a>
        <a href="#early-access" className="whitespace-nowrap hover:text-foreground">Early access</a>
      </nav>
    </header>
  );
}

/* ─────────────────────────────────────────────────────────────
   Ambient orbs (behind hero)
   ─────────────────────────────────────────────────────────── */
function AmbientOrbs() {
  const rm = useReducedMotion();
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="mesh-grid absolute inset-0 opacity-40" />
      <motion.div
        className="absolute -top-32 left-1/2 h-[560px] w-[560px] -translate-x-1/2 rounded-full"
        style={{ background: "radial-gradient(circle, color-mix(in oklab, var(--violet) 45%, transparent) 0%, transparent 60%)", filter: "blur(60px)" }}
        animate={rm ? undefined : { scale: [1, 1.08, 1], opacity: [0.55, 0.75, 0.55] }}
        transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute top-40 right-[10%] h-[380px] w-[380px] rounded-full"
        style={{ background: "radial-gradient(circle, color-mix(in oklab, var(--cyan) 40%, transparent) 0%, transparent 60%)", filter: "blur(70px)" }}
        animate={rm ? undefined : { scale: [1, 1.15, 1], opacity: [0.4, 0.65, 0.4], x: [0, 20, 0] }}
        transition={{ duration: 10, repeat: Infinity, ease: "easeInOut", delay: 1 }}
      />
      <motion.div
        className="absolute top-64 left-[8%] h-[300px] w-[300px] rounded-full"
        style={{ background: "radial-gradient(circle, color-mix(in oklab, var(--violet) 30%, transparent) 0%, transparent 60%)", filter: "blur(80px)" }}
        animate={rm ? undefined : { scale: [1, 1.2, 1], opacity: [0.3, 0.55, 0.3], x: [0, -15, 0] }}
        transition={{ duration: 12, repeat: Infinity, ease: "easeInOut", delay: 2 }}
      />
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   Hero
   ─────────────────────────────────────────────────────────── */
function Hero() {
  return (
    <section className="relative mx-auto max-w-6xl px-4 pb-14 pt-14 text-center sm:px-6 sm:pb-20 sm:pt-24">
      <AmbientOrbs />

      <motion.div
        initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}
        className="mx-auto inline-flex max-w-full items-center gap-2 rounded-full border border-foreground/10 bg-foreground/5 px-3 py-1.5 text-[11px] text-muted-foreground shadow-[inset_0_1px_0_var(--glass-highlight)] sm:px-4 sm:text-xs"
      >
        <span className="relative flex h-2 w-2 shrink-0">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--violet)] opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--violet)]" />
        </span>
        <span className="truncate">Private beta open · Retrieval-Augmented AI · Streaming citations</span>
      </motion.div>

      <motion.h1
        initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1, duration: 0.6 }}
        className="mx-auto mt-5 max-w-4xl text-balance text-[2.1rem] font-semibold leading-[1.05] tracking-tight sm:mt-6 sm:text-5xl md:text-6xl lg:text-7xl"
      >
        Turn Your Company Docs into an{" "}
        <span className="text-gradient-animated">Expert AI Agent.</span>
      </motion.h1>

      <motion.p
        initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 0.6 }}
        className="mx-auto mt-5 max-w-2xl text-balance text-sm text-muted-foreground sm:mt-6 sm:text-base md:text-lg"
      >
        Upload your PDFs, tune the personality, drop a single line of code on your site. Your customers get instant, grounded answers with page-level citations — 24/7.
      </motion.p>

      <motion.div
        initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3, duration: 0.6 }}
        className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:mt-10 sm:flex-row sm:flex-wrap sm:items-center"
      >
        <Link to="/auth" className="pulse-glow group inline-flex items-center justify-center gap-2 rounded-2xl bg-brand-gradient px-6 py-3 text-sm font-semibold text-primary-foreground transition-all hover:glow-violet hover:scale-[1.02]">
          Start free
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
        <a href="#how" className="inline-flex items-center justify-center gap-2 rounded-2xl border border-foreground/10 px-6 py-3 text-sm hover:bg-foreground/5 hover:border-foreground/20 transition-all">
          <Rocket className="h-4 w-4 text-[var(--cyan)]" />
          See how it works
        </a>
      </motion.div>

      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 0.6 }}
        className="mx-auto mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[11px] text-muted-foreground"
      >
        <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-[var(--cyan)]" /> No credit card</span>
        <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-[var(--cyan)]" /> 5-minute setup</span>
        <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-[var(--cyan)]" /> GDPR-safe</span>
      </motion.div>

      {/* Product mock */}
      <motion.div
        initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4, duration: 0.8 }}
        className="mx-auto mt-12 max-w-5xl sm:mt-16"
      >
        <ProductMock />
      </motion.div>
    </section>
  );
}

function ProductMock() {
  return (
    <div className="relative">
      <div className="glass-strong relative overflow-hidden rounded-2xl p-1 sm:rounded-3xl">
        <div className="rounded-[18px] bg-gradient-to-br from-black/70 via-black/50 to-[var(--violet)]/10 p-4 sm:rounded-[22px] sm:p-6 md:p-8">
          {/* faux browser bar */}
          <div className="mb-4 flex items-center gap-2 sm:mb-5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-400/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-yellow-400/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-green-400/70" />
            <span className="ml-3 truncate rounded-md bg-white/5 px-2 py-1 text-[10px] text-muted-foreground">docs.yoursite.com</span>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2">
            <div className="glass rounded-xl p-4 text-left sm:rounded-2xl sm:p-5">
              <div className="flex items-center gap-2 text-[10px] uppercase tracking-widest text-muted-foreground">
                <UserPlus className="h-3 w-3 text-[var(--cyan)]" /> Visitor asks
              </div>
              <div className="mt-2 text-sm">What's the SLA for our Enterprise plan?</div>
            </div>
            <div className="glass ring-brand rounded-xl p-4 text-left sm:rounded-2xl sm:p-5">
              <div className="flex items-center gap-2 text-[10px] uppercase tracking-widest text-muted-foreground">
                <Sparkles className="h-3 w-3 text-[var(--violet)]" /> DocuMind AI
              </div>
              <div className="mt-2 text-sm leading-relaxed">
                The answer is grounded in the retrieved source and linked back to the relevant page.
              </div>
              <div className="mt-3 inline-flex max-w-full items-center gap-1.5 truncate rounded-full border border-[var(--violet)]/40 bg-[var(--violet)]/10 px-2.5 py-1 text-[11px] text-[var(--violet)]">
                <FileStack className="h-3 w-3 shrink-0" />
                Page 4 · MSA_v3.pdf
              </div>
            </div>
          </div>
        </div>
      </div>
      {/* floating stat badges */}
      <FloatingBadge
        className="absolute -left-2 top-6 hidden sm:flex md:-left-10"
        delay={0.6} icon={<Clock className="h-3.5 w-3.5 text-[var(--cyan)]" />}
        label="Retrieval" value="Cited"
      />
      <FloatingBadge
        className="absolute -right-2 bottom-6 hidden sm:flex md:-right-10"
        delay={0.8} icon={<BarChart3 className="h-3.5 w-3.5 text-[var(--violet)]" />}
        label="Isolation" value="RLS"
      />
    </div>
  );
}

function FloatingBadge({ className = "", icon, label, value, delay = 0 }: { className?: string; icon: React.ReactNode; label: string; value: string; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.5 }}
      className={`glass-strong float-slow items-center gap-2 rounded-2xl px-3 py-2 shadow-lg ${className}`}
    >
      <span className="grid h-7 w-7 place-items-center rounded-lg bg-foreground/5">{icon}</span>
      <span className="flex flex-col leading-tight">
        <span className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</span>
        <span className="text-sm font-semibold">{value}</span>
      </span>
    </motion.div>
  );
}

/* ─────────────────────────────────────────────────────────────
   Stats strip
   ─────────────────────────────────────────────────────────── */
function StatsStrip() {
  const stats = [
    { v: "RLS", l: "Workspace isolation", icon: Shield },
    { v: "HMAC", l: "Signed widget events", icon: Zap },
    { v: "Cited", l: "Source-backed answers", icon: TrendingDown },
    { v: "20MB", l: "Document upload cap", icon: Globe },
  ];
  return (
    <section aria-label="Key metrics" className="mx-auto max-w-6xl px-4 sm:px-6">
      <div className="glass rounded-2xl p-5 sm:rounded-3xl sm:p-8">
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-4 sm:gap-8">
          {stats.map((s, i) => {
            const Icon = s.icon;
            return (
              <motion.div
                key={s.l}
                initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
                transition={{ delay: i * 0.06, duration: 0.4 }}
                className="flex flex-col items-center text-center"
              >
                <span className="mb-2 grid h-8 w-8 place-items-center rounded-lg bg-foreground/5 text-[var(--violet)]"><Icon className="h-4 w-4" /></span>
                <div className="text-2xl font-bold tracking-tight text-gradient sm:text-3xl">{s.v}</div>
                <div className="mt-1 text-[11px] uppercase tracking-widest text-muted-foreground">{s.l}</div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ─────────────────────────────────────────────────────────────
   Features (SVG illustrations)
   ─────────────────────────────────────────────────────────── */
function Features() {
  const items = [
    { Illo: IlloIngest, title: "Ingest anything", desc: "Drag-drop PDFs, DOCX, MD, or paste a URL. We extract, chunk, and vectorize with pgvector — page-perfect.", tag: "Multi-format" },
    { Illo: IlloTune, title: "Tune your agent", desc: "Set the tone, persona, and refusal behavior with a custom system prompt. Preview in real time.", tag: "No-code" },
    { Illo: IlloEmbed, title: "Embed anywhere", desc: "One <script> tag drops a glassy chat widget on any site. Fully white-labeled and themeable.", tag: "One-liner" },
  ];
  return (
    <section id="features" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
      <SectionTitle
        eyebrow="Features"
        title={<>Everything you need to <span className="text-gradient-animated">ship an AI expert.</span></>}
        subtitle="RAG infrastructure packaged behind a focused setup flow."
      />
      <div className="mt-10 grid gap-5 sm:mt-14 sm:gap-6 md:grid-cols-3">
        {items.map((f, i) => (
          <motion.div
            key={f.title}
            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
            transition={{ delay: i * 0.08, duration: 0.5 }}
            className="card-premium group overflow-hidden p-5 sm:p-6"
          >
            <div className="relative -mx-5 -mt-5 mb-4 aspect-[16/10] overflow-hidden rounded-t-[1.25rem] bg-gradient-to-br from-[var(--violet)]/15 to-[var(--cyan)]/10 sm:-mx-6 sm:-mt-6 sm:mb-5">
              <div className="absolute inset-0 mesh-grid opacity-40" />
              <div className="absolute inset-0 grid place-items-center p-6 transition-transform duration-700 group-hover:scale-[1.04]">
                <f.Illo />
              </div>
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-background/60 via-transparent to-transparent" />
            </div>
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold sm:text-lg">{f.title}</h3>
              <span className="rounded-full border border-foreground/10 bg-foreground/5 px-2 py-0.5 text-[10px] uppercase tracking-widest text-muted-foreground">{f.tag}</span>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{f.desc}</p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

/* ─────────────────────────────────────────────────────────────
   Custom SVG illustrations
   ─────────────────────────────────────────────────────────── */
function IlloIngest() {
  return (
    <svg viewBox="0 0 220 140" className="h-full w-full max-h-full" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <defs>
        <linearGradient id="g1" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--violet)" stopOpacity="0.9" />
          <stop offset="100%" stopColor="var(--cyan)" stopOpacity="0.9" />
        </linearGradient>
      </defs>
      {/* dashed drop zone */}
      <rect x="14" y="16" width="120" height="108" rx="14" stroke="url(#g1)" strokeWidth="1.5" strokeDasharray="5 5" opacity="0.9" />
      <g transform="translate(50,42)">
        <path d="M24 0v34M24 34l-10-10M24 34l10-10" stroke="url(#g1)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="4" y="42" width="40" height="4" rx="2" fill="url(#g1)" opacity="0.6" />
      </g>
      {/* stack of docs on right */}
      <g transform="translate(150,26)">
        <rect x="0" y="0" width="54" height="70" rx="6" fill="var(--glass-bg)" stroke="var(--glass-border)" />
        <rect x="8" y="10" width="38" height="3" rx="1.5" fill="url(#g1)" />
        <rect x="8" y="18" width="30" height="3" rx="1.5" fill="var(--muted-foreground)" opacity="0.5" />
        <rect x="8" y="26" width="34" height="3" rx="1.5" fill="var(--muted-foreground)" opacity="0.5" />
        <rect x="8" y="34" width="20" height="3" rx="1.5" fill="var(--muted-foreground)" opacity="0.5" />
        <rect x="8" y="46" width="38" height="14" rx="3" fill="url(#g1)" opacity="0.15" />
      </g>
      <g transform="translate(158,44)">
        <rect x="0" y="0" width="54" height="70" rx="6" fill="var(--glass-bg-strong)" stroke="var(--glass-border)" />
        <rect x="8" y="10" width="30" height="3" rx="1.5" fill="url(#g1)" />
        <rect x="8" y="18" width="38" height="3" rx="1.5" fill="var(--muted-foreground)" opacity="0.5" />
        <rect x="8" y="26" width="24" height="3" rx="1.5" fill="var(--muted-foreground)" opacity="0.5" />
      </g>
    </svg>
  );
}

function IlloTune() {
  return (
    <svg viewBox="0 0 220 140" className="h-full w-full" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <defs>
        <linearGradient id="g2" x1="0" x2="1"><stop offset="0" stopColor="var(--violet)" /><stop offset="1" stopColor="var(--cyan)" /></linearGradient>
      </defs>
      {[24, 60, 96].map((y, i) => (
        <g key={i} transform={`translate(20,${y})`}>
          <rect x="0" y="10" width="180" height="4" rx="2" fill="var(--foreground)" opacity="0.15" />
          <rect x="0" y="10" width={[110, 60, 140][i]} height="4" rx="2" fill="url(#g2)" />
          <circle cx={[110, 60, 140][i]} cy="12" r="9" fill="var(--background)" stroke="url(#g2)" strokeWidth="2" />
          <text x="185" y="16" fontSize="9" fill="var(--muted-foreground)" fontFamily="var(--font-mono)">{["Tone", "Refuse", "Depth"][i]}</text>
        </g>
      ))}
    </svg>
  );
}

function IlloEmbed() {
  return (
    <svg viewBox="0 0 220 140" className="h-full w-full" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <defs>
        <linearGradient id="g3" x1="0" x2="1"><stop offset="0" stopColor="var(--violet)" /><stop offset="1" stopColor="var(--cyan)" /></linearGradient>
      </defs>
      <rect x="14" y="18" width="192" height="104" rx="12" fill="var(--glass-bg)" stroke="var(--glass-border)" />
      <rect x="14" y="18" width="192" height="18" rx="12" fill="var(--foreground)" opacity="0.08" />
      <circle cx="26" cy="27" r="2.5" fill="#ff6b6b" opacity="0.7" />
      <circle cx="36" cy="27" r="2.5" fill="#ffd93d" opacity="0.7" />
      <circle cx="46" cy="27" r="2.5" fill="#6bcb77" opacity="0.7" />
      <g fontFamily="var(--font-mono)" fontSize="8">
        <text x="26" y="56" fill="var(--muted-foreground)">&lt;script</text>
        <text x="26" y="70" fill="var(--violet)">  src="/widget.js"</text>
        <text x="26" y="84" fill="var(--cyan)">  data-key="pk_..."</text>
        <text x="26" y="98" fill="var(--muted-foreground)">&gt;&lt;/script&gt;</text>
      </g>
      {/* floating widget bubble */}
      <g transform="translate(150,80)">
        <rect x="0" y="0" width="46" height="34" rx="8" fill="url(#g3)" opacity="0.95" />
        <circle cx="12" cy="17" r="3" fill="white" opacity="0.9" />
        <circle cx="22" cy="17" r="3" fill="white" opacity="0.6" />
        <circle cx="32" cy="17" r="3" fill="white" opacity="0.4" />
      </g>
    </svg>
  );
}

/* ─────────────────────────────────────────────────────────────
   Live chat preview (typing animation)
   ─────────────────────────────────────────────────────────── */
function LiveChatPreview() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
      <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
        <div>
          <span className="inline-block rounded-full border border-foreground/10 bg-foreground/5 px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Live experience</span>
          <h2 className="mt-4 text-balance text-2xl font-semibold tracking-tight sm:text-3xl md:text-4xl">
            Streaming answers with{" "}
            <span className="text-gradient-animated">verifiable citations.</span>
          </h2>
          <p className="mt-4 text-sm text-muted-foreground md:text-base">
            Responses are generated from retrieved source context and can include page-level citations. Like any LLM system, answers can still be wrong, so the UI keeps source verification close to the response.
          </p>
          <ul className="mt-6 space-y-3 text-sm">
            <li className="flex items-start gap-3"><span className="mt-0.5 grid h-6 w-6 place-items-center rounded-md bg-[var(--violet)]/15 text-[var(--violet)]"><MessageSquare className="h-3.5 w-3.5" /></span>Token-by-token streaming for instant perceived response</li>
            <li className="flex items-start gap-3"><span className="mt-0.5 grid h-6 w-6 place-items-center rounded-md bg-[var(--cyan)]/15 text-[var(--cyan)]"><FileStack className="h-3.5 w-3.5" /></span>Page-level citations back to the source document</li>
            <li className="flex items-start gap-3"><span className="mt-0.5 grid h-6 w-6 place-items-center rounded-md bg-[var(--violet)]/15 text-[var(--violet)]"><Layers className="h-3.5 w-3.5" /></span>Multi-turn context with structured memory</li>
          </ul>
        </div>
        <motion.div
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
          className="glass-strong relative overflow-hidden rounded-3xl p-4 sm:p-6"
        >
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[var(--violet)]/25 blur-3xl orb-drift" />
          <div className="pointer-events-none absolute -bottom-16 -left-16 h-56 w-56 rounded-full bg-[var(--cyan)]/20 blur-3xl orb-drift" style={{ animationDelay: "3s" }} />
          <div className="relative flex items-center justify-between border-b border-foreground/10 pb-3">
            <div className="flex items-center gap-2">
              <div className="grid h-8 w-8 place-items-center rounded-lg bg-brand-gradient text-primary-foreground"><Sparkles className="h-4 w-4" /></div>
              <div className="leading-tight">
                <div className="text-sm font-semibold">DocuMind Assistant</div>
                <div className="text-[10px] text-muted-foreground">Online · source-grounded</div>
              </div>
            </div>
            <span className="rounded-full bg-[var(--cyan)]/15 px-2 py-0.5 text-[10px] font-medium text-[var(--cyan)]">Live</span>
          </div>
          <div className="mt-4 space-y-3">
            <ChatBubble role="user">How do I revoke an API key?</ChatBubble>
            <ChatBubble role="assistant">
              Head to <span className="text-[var(--violet)]">Settings → API Keys</span>, click the key, and hit <span className="font-semibold">Revoke</span>. All active sessions using that key are terminated instantly.
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--violet)]/40 bg-[var(--violet)]/10 px-2.5 py-1 text-[11px] text-[var(--violet)]">
                <FileStack className="h-3 w-3" /> Page 12 · SecurityGuide.pdf
              </div>
            </ChatBubble>
            <ChatBubble role="user">Can I rotate it programmatically?</ChatBubble>
            <div className="flex items-start gap-2">
              <div className="grid h-7 w-7 place-items-center rounded-lg bg-brand-gradient text-primary-foreground"><Sparkles className="h-3.5 w-3.5" /></div>
              <div className="glass ring-brand max-w-[80%] rounded-2xl rounded-tl-sm px-4 py-3">
                <div className="flex items-center gap-1">
                  <span className="typing-dot inline-block h-1.5 w-1.5 rounded-full bg-[var(--violet)]" style={{ animationDelay: "0s" }} />
                  <span className="typing-dot inline-block h-1.5 w-1.5 rounded-full bg-[var(--violet)]" style={{ animationDelay: "0.2s" }} />
                  <span className="typing-dot inline-block h-1.5 w-1.5 rounded-full bg-[var(--violet)]" style={{ animationDelay: "0.4s" }} />
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

function ChatBubble({ role, children }: { role: "user" | "assistant"; children: React.ReactNode }) {
  const isUser = role === "user";
  return (
    <div className={`flex items-start gap-2 ${isUser ? "justify-end" : ""}`}>
      {!isUser && <div className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-gradient text-primary-foreground"><Sparkles className="h-3.5 w-3.5" /></div>}
      <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${isUser ? "rounded-tr-sm bg-brand-gradient text-primary-foreground" : "rounded-tl-sm glass"}`}>
        {children}
      </div>
      {isUser && <div className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-foreground/10"><UserPlus className="h-3.5 w-3.5" /></div>}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   Bento grid
   ─────────────────────────────────────────────────────────── */
function BentoGrid() {
  const tiles = [
    { icon: FileStack, title: "Multi-format ingestion", desc: "PDF, DOCX, TXT, MD — or paste any URL. We fetch, extract, chunk, and vectorize.", className: "md:col-span-2 md:row-span-2", accent: "violet" },
    { icon: UserPlus, title: "Stealth lead capture", desc: "AI extracts name, email, company from natural chat — no forms, no friction.", className: "md:col-span-2", accent: "cyan" },
    { icon: TrendingDown, title: "Unanswered insights", desc: "See exactly where your bot fails. Cluster gaps. Fill them.", className: "", accent: "violet" },
    { icon: Shield, title: "Rate-limited & domain-locked", desc: "Per-IP and per-widget limits with origin allowlists and fail-closed rate-limit handling.", className: "", accent: "cyan" },
    { icon: Zap, title: "Streaming answers", desc: "Token-by-token responses with live citations back to the source page.", className: "md:col-span-2", accent: "violet" },
    { icon: Globe, title: "Embed anywhere", desc: "One <script> tag. Any framework. White-labeled and themeable; privacy obligations still depend on the deployment.", className: "md:col-span-2", accent: "cyan" },
  ] as const;

  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
      <SectionTitle
        eyebrow="Platform"
        title={<>Built for teams that <span className="text-gradient-animated">ship fast.</span></>}
        subtitle="Everything a real B2B knowledge-base needs — no half-measures."
      />
      <div className="mt-10 grid grid-cols-1 gap-4 sm:mt-14 md:grid-cols-4 md:auto-rows-[180px]">
        {tiles.map((t, i) => {
          const Icon = t.icon;
          const glowColor = t.accent === "violet" ? "var(--violet)" : "var(--cyan)";
          return (
            <motion.div
              key={t.title}
              initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-50px" }}
              transition={{ delay: i * 0.06, duration: 0.5 }}
              className={`card-premium group overflow-hidden p-5 sm:p-6 ${t.className}`}
            >
              <div className="absolute -right-8 -top-8 h-32 w-32 rounded-full opacity-0 blur-3xl transition-opacity duration-500 group-hover:opacity-60" style={{ background: glowColor }} />
              <div className="relative flex h-full flex-col">
                <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-foreground/10 bg-foreground/5 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3" style={{ color: glowColor }}>
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold sm:text-lg">{t.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{t.desc}</p>
              </div>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}

/* ─────────────────────────────────────────────────────────────
   How it works
   ─────────────────────────────────────────────────────────── */
function HowItWorks() {
  const steps = [
    { n: "01", t: "Upload docs", d: "Drop your PDFs. We chunk and vectorize automatically.", Icon: Upload },
    { n: "02", t: "Tune the AI", d: "Customize name, greeting, personality, and refusal policy.", Icon: SlidersHorizontal },
    { n: "03", t: "Embed & launch", d: "Paste one <script> tag. Your widget is live worldwide.", Icon: Code2 },
  ];
  return (
    <section id="how" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
      <SectionTitle
        eyebrow="Workflow"
        title={<>Live in <span className="text-gradient-animated">under 5 minutes.</span></>}
        subtitle="No engineers needed. Three steps from PDF to production."
      />
      <div className="relative mt-12">
        {/* connector line */}
        <div aria-hidden className="pointer-events-none absolute inset-x-8 top-8 hidden h-px bg-gradient-to-r from-transparent via-[var(--violet)]/50 to-transparent md:block" />
        <div className="grid gap-5 sm:gap-6 md:grid-cols-3">
          {steps.map((s, i) => (
            <motion.div
              key={s.n}
              initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
              transition={{ delay: i * 0.1, duration: 0.5 }}
              className="card-premium p-5 sm:p-6"
            >
              <div className="flex items-center gap-3">
                <div className="relative grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[var(--violet)]/20 to-[var(--cyan)]/15 ring-brand">
                  <s.Icon className="h-6 w-6 text-[var(--violet)]" />
                </div>
                <div className="text-3xl font-bold tracking-tight text-gradient sm:text-4xl">{s.n}</div>
              </div>
              <h3 className="mt-4 text-base font-semibold sm:text-lg">{s.t}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{s.d}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─────────────────────────────────────────────────────────────
   Security
   ─────────────────────────────────────────────────────────── */
function Security() {
  const items = [
    { Icon: Lock, title: "Row-level security", desc: "Workspace-scoped row-level security and server-side membership checks are used to enforce tenant boundaries." },
    { Icon: Shield, title: "Data-rights workflows", desc: "Data export/erasure workflows and DPA templates are included; compliance status depends on the operator and deployment." },
    { Icon: Fingerprint, title: "MFA + super-admin gates", desc: "TOTP-based 2FA. Recovery codes hashed. Privileged actions logged and reviewable." },
    { Icon: Cpu, title: "Rate-limited edge", desc: "Circuit breakers, per-IP throttles, HMAC-signed widget tokens, origin allowlists." },
  ];
  return (
    <section id="security" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
      <SectionTitle
        eyebrow="Security"
        title={<>Production-focused controls by <span className="text-gradient-animated">design.</span></>}
        subtitle="Not a checkbox — a first-class engineering commitment."
      />
      <div className="mt-10 grid gap-4 sm:mt-14 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((s, i) => (
          <motion.div
            key={s.title}
            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
            transition={{ delay: i * 0.06, duration: 0.5 }}
            className="card-premium p-5 sm:p-6"
          >
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-[var(--violet)]/10 text-[var(--violet)]">
              <s.Icon className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-semibold">{s.title}</h3>
            <p className="mt-2 text-sm text-muted-foreground">{s.desc}</p>
          </motion.div>
        ))}
      </div>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-2 text-[11px]">
        {["GDPR", "DPA", "RLS", "MFA", "HMAC", "TLS 1.3", "SSO-ready"].map((b) => (
          <span key={b} className="rounded-full border border-foreground/10 bg-foreground/5 px-3 py-1 uppercase tracking-widest text-muted-foreground">{b}</span>
        ))}
      </div>
    </section>
  );
}

/* ─────────────────────────────────────────────────────────────
   FAQ
   ─────────────────────────────────────────────────────────── */
function FAQ() {
  const qs = [
    { q: "How does DocuMind handle hallucinations?", a: "Every answer is grounded in retrieved chunks from your source docs, with page-level citations. If we can't find grounding, the agent politely refuses instead of guessing." },
    { q: "What file formats can I upload?", a: "PDF, DOCX, TXT, and Markdown. You can also paste a URL and we'll fetch and extract the page content automatically." },
    { q: "Is my data used to train shared models?", a: "No. Your documents are private to your workspace. We never mix your data into training corpora, and per-workspace row-level security enforces isolation at the database layer." },
    { q: "How fast is a typical response?", a: "Median first-token latency is under 900ms. Answers stream token-by-token so users see progress immediately." },
    { q: "Can I white-label the widget?", a: "Yes. Color, name, greeting, avatar, refusal policy, and system prompt are all configurable. The <script> tag is a one-liner." },
    { q: "What happens when I hit my plan limits?", a: "You'll see a friendly notice in-app with an upgrade path. We never silently degrade the experience for your visitors." },
  ];
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="mx-auto max-w-4xl px-4 py-16 sm:px-6 sm:py-24">
      <SectionTitle
        eyebrow="FAQ"
        title={<>Questions, <span className="text-gradient-animated">answered.</span></>}
        subtitle="Everything the sharp folks ask before signing up."
      />
      <div className="mt-10 space-y-3">
        {qs.map((item, i) => {
          const isOpen = open === i;
          return (
            <div key={item.q} className="card-premium overflow-hidden">
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : i)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-foreground/5 sm:px-6 sm:py-5"
                aria-expanded={isOpen}
              >
                <span className="text-sm font-semibold sm:text-base">{item.q}</span>
                <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-300 ${isOpen ? "rotate-180 text-[var(--violet)]" : ""}`} />
              </button>
              <motion.div
                initial={false}
                animate={{ height: isOpen ? "auto" : 0, opacity: isOpen ? 1 : 0 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden"
              >
                <p className="px-5 pb-5 text-sm text-muted-foreground sm:px-6 sm:pb-6">{item.a}</p>
              </motion.div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ─────────────────────────────────────────────────────────────
   Early access (unchanged logic)
   ─────────────────────────────────────────────────────────── */
function EarlyAccess() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (status === "loading") return;
    const trimmed = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setStatus("error"); setErrorMsg("Please enter a valid work email."); return;
    }
    setStatus("loading"); setErrorMsg("");
    try {
      const { requestEarlyAccess } = await import("@/lib/early-access.functions");
      await requestEarlyAccess({ data: { email: trimmed } });
      setStatus("success"); setEmail("");
    } catch (err) {
      setStatus("error");
      setErrorMsg(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    }
  }

  return (
    <section id="early-access" className="mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-24">
      <div className="glass-strong relative overflow-hidden rounded-3xl p-5 sm:p-8 md:p-12">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[var(--violet)]/25 blur-3xl orb-drift" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-[var(--cyan)]/20 blur-3xl orb-drift" style={{ animationDelay: "4s" }} />
        <div className="relative grid gap-8 sm:gap-10 md:grid-cols-2 md:items-center">
          <div>
            <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-foreground/10 bg-foreground/5 px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              <Sparkles className="h-3 w-3 shrink-0 text-[var(--violet)]" />
              <span className="truncate">Private beta · Limited seats</span>
            </div>
            <h2 className="mt-4 text-balance text-2xl font-semibold tracking-tight sm:text-3xl md:text-4xl">
              Request <span className="text-gradient-animated">early access.</span>
            </h2>
            <p className="mt-3 text-sm text-muted-foreground md:text-base">
              This is an independent build with an early-access flow. Drop your email if you want to test it or provide feedback.
            </p>
            <ul className="mt-5 space-y-2.5 text-sm sm:mt-6">
              <li className="flex items-start gap-2.5"><span className="mt-0.5 grid h-5 w-5 place-items-center rounded-md bg-[var(--cyan)]/15 text-[var(--cyan)]"><Check className="h-3 w-3" /></span>Early-access feedback loop</li>
              <li className="flex items-start gap-2.5"><span className="mt-0.5 grid h-5 w-5 place-items-center rounded-md bg-[var(--cyan)]/15 text-[var(--cyan)]"><Check className="h-3 w-3" /></span>Guided setup for early-access testers</li>
              <li className="flex items-start gap-2.5"><span className="mt-0.5 grid h-5 w-5 place-items-center rounded-md bg-[var(--cyan)]/15 text-[var(--cyan)]"><Check className="h-3 w-3" /></span>Direct feedback channel with the builder</li>
            </ul>
          </div>

          <form onSubmit={onSubmit} className="glass rounded-2xl p-5 sm:p-6">
            <label htmlFor="early-email" className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Your work email</label>
            <div className="mt-2 flex items-center gap-2 rounded-xl border border-foreground/10 bg-foreground/[0.03] px-3 py-2.5 transition-colors focus-within:border-[var(--violet)]/60">
              <Mail className="h-4 w-4 text-muted-foreground" />
              <input
                id="early-email" type="email" required value={email}
                onChange={(e) => { setEmail(e.target.value); if (status === "error") setStatus("idle"); }}
                placeholder="you@company.com"
                disabled={status === "loading" || status === "success"}
                className="flex-1 min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground/60 disabled:opacity-60"
              />
            </div>
            <button
              type="submit"
              disabled={status === "loading" || status === "success"}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-gradient py-2.5 text-sm font-semibold text-primary-foreground transition-all hover:glow-violet hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {status === "loading" ? "Sending…" : status === "success" ? "Request received ✓" : (<>Request access <ArrowRight className="h-4 w-4" /></>)}
            </button>
            {status === "success" && <p className="mt-3 text-xs text-[var(--cyan)]">Thanks! I’ll review the request and follow up at the email you provided.</p>}
            {status === "error" && <p className="mt-3 text-xs text-red-400">{errorMsg}</p>}
            {status !== "success" && status !== "error" && (
              <p className="mt-3 text-xs text-muted-foreground">
                By requesting access you agree to our{" "}
                <Link to="/privacy" className="underline hover:text-foreground">Privacy</Link> and{" "}
                <Link to="/terms" className="underline hover:text-foreground">Terms</Link>.
              </p>
            )}
          </form>
        </div>
      </div>
    </section>
  );
}

/* ─────────────────────────────────────────────────────────────
   CTA
   ─────────────────────────────────────────────────────────── */
function CTA() {
  return (
    <section className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6 sm:py-24">
      <div className="glass-strong relative overflow-hidden rounded-3xl px-5 py-14 sm:px-8 sm:py-16">
        <div aria-hidden className="pointer-events-none absolute inset-0 mesh-grid opacity-30" />
        <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-[400px] w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-full orb-drift" style={{ background: "radial-gradient(circle, color-mix(in oklab, var(--violet) 40%, transparent) 0%, transparent 60%)", filter: "blur(50px)" }} />
        <div className="relative">
          <div className="mx-auto mb-5 inline-flex items-center gap-1.5 rounded-full border border-foreground/10 bg-foreground/5 px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
            <Star className="h-3 w-3 text-[var(--cyan)]" /> Focused setup flow
          </div>
          <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl md:text-5xl">
            Ready to build your <span className="text-gradient-animated">AI expert?</span>
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-sm text-muted-foreground sm:text-base">
            Sign up, drop a PDF, and paste one script tag. That's it.
          </p>
          <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <Link to="/auth" className="pulse-glow group inline-flex items-center justify-center gap-2 rounded-2xl bg-brand-gradient px-7 py-3.5 text-sm font-semibold text-primary-foreground transition-all hover:glow-violet hover:scale-[1.02] sm:px-8 sm:py-4">
              Get started free
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <a href="#faq" className="inline-flex items-center justify-center gap-2 rounded-2xl border border-foreground/10 px-6 py-3.5 text-sm hover:bg-foreground/5 hover:border-foreground/20 transition-all sm:px-7">
              Read the FAQ
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ─────────────────────────────────────────────────────────────
   Section title helper
   ─────────────────────────────────────────────────────────── */
function SectionTitle({ eyebrow, title, subtitle }: { eyebrow?: string; title: React.ReactNode; subtitle?: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      {eyebrow && <span className="inline-block rounded-full border border-foreground/10 bg-foreground/5 px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">{eyebrow}</span>}
      <h2 className="mt-4 text-balance text-2xl font-semibold tracking-tight sm:text-3xl md:text-4xl">{title}</h2>
      {subtitle && <p className="mx-auto mt-3 max-w-xl text-balance text-sm text-muted-foreground sm:mt-4 sm:text-base">{subtitle}</p>}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   Footer
   ─────────────────────────────────────────────────────────── */
function SiteFooter() {
  return (
    <footer className="relative mt-8 border-t border-foreground/10">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl overflow-hidden ring-brand">
                <img src={logoUrl} alt="DocuMind AI" width={40} height={40} className="h-10 w-10 object-contain" />
              </div>
              <span className="text-sm font-semibold text-gradient-animated">DocuMind AI</span>
            </Link>
            <p className="mt-4 max-w-sm text-sm text-muted-foreground">
              Independent RAG knowledge-system build for document-grounded AI assistance.
            </p>
          </div>

          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-foreground/70">Product</div>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><a href="#features" className="text-muted-foreground hover:text-foreground transition-colors">Features</a></li>
              <li><a href="#how" className="text-muted-foreground hover:text-foreground transition-colors">How it works</a></li>
              <li><a href="#security" className="text-muted-foreground hover:text-foreground transition-colors">Security</a></li>
              <li><a href="#faq" className="text-muted-foreground hover:text-foreground transition-colors">FAQ</a></li>
              <li><a href="#early-access" className="text-muted-foreground hover:text-foreground transition-colors">Early access</a></li>
            </ul>
          </div>

          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-foreground/70">Legal</div>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><Link to="/privacy" className="text-muted-foreground hover:text-foreground transition-colors">Privacy</Link></li>
              <li><Link to="/terms" className="text-muted-foreground hover:text-foreground transition-colors">Terms</Link></li>
              <li><Link to="/dpa" className="text-muted-foreground hover:text-foreground transition-colors">DPA</Link></li>
              <li><Link to="/security" className="text-muted-foreground hover:text-foreground transition-colors">Security</Link></li>
              <li><Link to="/nda" className="text-muted-foreground hover:text-foreground transition-colors">NDA</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-foreground/10 pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center">
          <div className="inline-flex items-center gap-2">
            <Building2 className="h-3.5 w-3.5" />
            © {new Date().getFullYear()} DocuMind AI · independent build by <span className="text-foreground/80">Muhammad Daniyal</span>
          </div>
          <div className="inline-flex flex-wrap items-center gap-x-4 gap-y-1">
            <a href="mailto:daniyal@agenticcore.tech" className="hover:text-foreground transition-colors">daniyal@agenticcore.tech</a>
            <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-[var(--cyan)] shadow-[0_0_8px_var(--cyan)]" /> Independent build</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
