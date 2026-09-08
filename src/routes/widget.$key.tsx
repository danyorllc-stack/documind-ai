import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  Send, Loader2, Sparkles, X, Maximize2, Minimize2,
  Sun, Moon, Trash2, Copy, Check, RotateCcw, ChevronDown,
  Mic, MicOff, Volume2, VolumeX, LifeBuoy, ExternalLink,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";

export const Route = createFileRoute("/widget/$key")({
  loader: async ({ params }) => {
    // Widget RPCs are service_role-only (no anon/authenticated EXECUTE).
    // This loader runs server-side, so use the admin client to call them.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Public-safe subset only — no secrets or system prompt returned to browser
    const { data } = await supabaseAdmin.rpc("get_widget_public_context", { _widget_key: params.key });
    const ctx = (data ?? [])[0] as any;
    if (!ctx) throw new Error("Widget not found");
    let nudges: any[] = [];
    let actions: any[] = [];
    if (ctx.workspace_id) {
      const [nz, ac] = await Promise.all([
        // Safe RPC — only display columns, sanitized cta_url (blocks non-http links)
        supabaseAdmin.rpc("list_widget_nudges_public", { _widget_key: params.key }),
        // Safe RPC returns only display columns (no webhook_url / webhook_secret)
        supabaseAdmin.rpc("list_widget_actions_public", { _widget_key: params.key }),
      ]);
      nudges = (nz.data as any[]) ?? [];
      actions = (ac.data as any[]) ?? [];
    }
    // Mint the initial HMAC-signed bootstrap token server-side so the very
    // first chat request already carries Authorization: Bearer <token>.
    // Grace-mode on the server accepts requests without it, but shipping the
    // token from day one prevents any usage_deny_log noise for fresh embeds.
    let widgetToken: string | null = null;
    let widgetTokenExp = 0;
    try {
      const { signWidgetToken } = await import("@/lib/widget-token.server");
      const ttl = 15 * 60;
      widgetToken = await signWidgetToken({ workspaceKey: params.key, origin: null, ttlSec: ttl });
      widgetTokenExp = Math.floor(Date.now() / 1000) + ttl;
    } catch (err) {
      // WIDGET_TOKEN_SECRET missing in dev → keep working (grace mode).
      console.warn("[widget] token mint skipped:", (err as Error).message);
    }
    return {
      widgetKey: params.key,
      bot_name: ctx.bot_name as string,
      greeting_message: ctx.greeting_message as string,
      primary_color: ctx.primary_color as string,
      voice_enabled: !!ctx.voice_enabled,
      escalation_enabled: !!ctx.escalation_enabled,
      hide_branding: !!ctx.hide_branding,
      nudges,
      actions,
      widgetToken,
      widgetTokenExp,
    };
  },
  head: () => ({
    meta: [
      { title: "Chat Widget" },
      { name: "robots", content: "noindex" },
      { name: "viewport", content: "width=device-width,initial-scale=1,viewport-fit=cover" },
    ],
  }),
  errorComponent: () => (
    <div style={{ padding: 24, color: "#fff", background: "#0a0a0f", height: "100vh", fontFamily: "system-ui" }}>
      Widget not found. Check your embed key.
    </div>
  ),
  component: WidgetPage,
});


type Msg = { id: string; role: "user" | "assistant"; content: string };
type Theme = "dark" | "light";

const THEME_KEY = "documind-widget-theme";
const HIST_KEY = (k: string) => `documind-widget-history:${k}`;
const SESSION_KEY = (k: string) => `documind-widget-session:${k}`;

function getSessionId(widgetKey: string): string {
  try {
    const existing = localStorage.getItem(SESSION_KEY(widgetKey));
    if (existing) return existing;
    const fresh = crypto.randomUUID();
    localStorage.setItem(SESSION_KEY(widgetKey), fresh);
    return fresh;
  } catch {
    return crypto.randomUUID();
  }
}

function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, set] = useState<Theme>("dark");
  useEffect(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY) as Theme | null;
      if (saved === "dark" || saved === "light") set(saved);
      else set(matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
    } catch { /* noop */ }
  }, []);
  const setTheme = (t: Theme) => {
    set(t);
    try { localStorage.setItem(THEME_KEY, t); } catch { /* noop */ }
  };
  return [theme, setTheme];
}

function hexToRgba(hex: string, a: number) {
  const h = hex.replace("#", "");
  const bigint = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  const r = (bigint >> 16) & 255, g = (bigint >> 8) & 255, b = bigint & 255;
  return `rgba(${r},${g},${b},${a})`;
}

function WidgetPage() {
  const { widgetKey, bot_name, greeting_message, primary_color, nudges, actions, voice_enabled, escalation_enabled, hide_branding, widgetToken, widgetTokenExp } = Route.useLoaderData();
  // Live token state — starts from the SSR-minted token, refreshed on demand
  // before expiry (or after a 401 from /api/public/widget-chat with
  // reason=expired). Refs so the async refresher never triggers a re-render.
  const tokenRef = useRef<string | null>(widgetToken ?? null);
  const tokenExpRef = useRef<number>(widgetTokenExp ?? 0);
  const refreshInFlight = useRef<Promise<string | null> | null>(null);
  async function refreshWidgetToken(): Promise<string | null> {
    if (refreshInFlight.current) return refreshInFlight.current;
    const p = (async () => {
      try {
        const res = await fetch("/api/public/widget-token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ widget_key: widgetKey }),
        });
        if (!res.ok) return null;
        const j = (await res.json()) as { token?: string; expires_at?: number };
        if (j.token) {
          tokenRef.current = j.token;
          tokenExpRef.current = j.expires_at ?? Math.floor(Date.now() / 1000) + 15 * 60;
          return j.token;
        }
        return null;
      } catch { return null; }
      finally { refreshInFlight.current = null; }
    })();
    refreshInFlight.current = p;
    return p;
  }
  async function ensureFreshToken(): Promise<string | null> {
    const now = Math.floor(Date.now() / 1000);
    if (tokenRef.current && tokenExpRef.current - now > 60) return tokenRef.current;
    return refreshWidgetToken();
  }
  const tint = primary_color || "#8B5CF6";
  const [theme, setTheme] = useTheme();
  const [expanded, setExpanded] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeNudge, setActiveNudge] = useState<any | null>(null);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [recording, setRecording] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [handoffSent, setHandoffSent] = useState(false);
  const [formAction, setFormAction] = useState<any | null>(null);
  const [ddrOpen, setDdrOpen] = useState(false);
  const [ddrEmail, setDdrEmail] = useState("");
  const [ddrReason, setDdrReason] = useState("");
  const [ddrBusy, setDdrBusy] = useState(false);
  const [ddrDone, setDdrDone] = useState<null | "ok" | string>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const spokenRef = useRef<Set<string>>(new Set());

  const greet: Msg = { id: "greet", role: "assistant", content: greeting_message };
  const [messages, setMessages] = useState<Msg[]>([greet]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);



  // Restore history
  useEffect(() => {
    try {
      const raw = localStorage.getItem(HIST_KEY(widgetKey));
      if (raw) {
        const parsed = JSON.parse(raw) as Msg[];
        if (Array.isArray(parsed) && parsed.length) setMessages(parsed);
      }
    } catch { /* noop */ }
    // focus composer
    setTimeout(() => inputRef.current?.focus(), 60);
  }, [widgetKey]);

  // Persist history (skip if only greeting)
  useEffect(() => {
    try {
      if (messages.length <= 1) return;
      localStorage.setItem(HIST_KEY(widgetKey), JSON.stringify(messages));
    } catch { /* noop */ }
  }, [messages, widgetKey]);

  // Auto-scroll & scroll-button visibility
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
      setShowScrollBtn(distance > 120);
    };
    el.addEventListener("scroll", onScroll);
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  // Auto-grow textarea
  useEffect(() => {
    if (!inputRef.current) return;
    inputRef.current.style.height = "auto";
    inputRef.current.style.height = Math.min(inputRef.current.scrollHeight, 140) + "px";
  }, [input]);

  // Notify host when expand state changes
  useEffect(() => {
    try { window.parent?.postMessage({ type: "documind:expand", expanded }, "*"); } catch { /* noop */ }
  }, [expanded]);

  // Proactive nudge triggers (time_on_page + idle inside widget)
  useEffect(() => {
    if (!nudges?.length || activeNudge) return;
    const seenKey = `documind-nudges-shown:${widgetKey}`;
    const seen: string[] = (() => { try { return JSON.parse(localStorage.getItem(seenKey) || "[]"); } catch { return []; } })();
    const eligible = (nudges as any[]).filter((n) => !seen.includes(n.id));
    if (!eligible.length) return;

    const timers: ReturnType<typeof setTimeout>[] = [];
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    const fire = (n: any) => {
      if (activeNudge) return;
      setActiveNudge(n);
      try { localStorage.setItem(seenKey, JSON.stringify([...seen, n.id])); } catch { /* noop */ }
    };

    for (const n of eligible) {
      if (n.trigger_type === "time_on_page") {
        timers.push(setTimeout(() => fire(n), Math.max(1, n.trigger_value) * 1000));
      } else if (n.trigger_type === "idle") {
        const resetIdle = () => {
          if (idleTimer) clearTimeout(idleTimer);
          idleTimer = setTimeout(() => fire(n), Math.max(5, n.trigger_value) * 1000);
        };
        ["mousemove", "keydown", "touchstart", "scroll"].forEach((e) => window.addEventListener(e, resetIdle, { passive: true }));
        resetIdle();
      }
    }
    return () => {
      timers.forEach(clearTimeout);
      if (idleTimer) clearTimeout(idleTimer);
    };
  }, [nudges, widgetKey, activeNudge]);

  // Play TTS for new assistant messages when enabled
  const playTts = async (text: string) => {
    if (!text.trim()) return;
    try {
      const res = await fetch("/api/public/widget-voice-tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ widget_key: widgetKey, text }),
      });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      if (audioElRef.current) { audioElRef.current.pause(); URL.revokeObjectURL(audioElRef.current.src); }
      const audio = new Audio(url);
      audioElRef.current = audio;
      await audio.play().catch(() => {});
    } catch { /* noop */ }
  };

  useEffect(() => {
    if (!ttsEnabled || !voice_enabled || busy) return;
    const last = messages[messages.length - 1];
    if (!last || last.role !== "assistant" || !last.content || last.id === "greet") return;
    if (spokenRef.current.has(last.id)) return;
    spokenRef.current.add(last.id);
    playTts(last.content);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, busy, ttsEnabled, voice_enabled]);

  const toggleRecord = async () => {
    if (voiceBusy) return;
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "" });
      recorderRef.current = mr;
      audioChunksRef.current = [];
      mr.ondataavailable = (e) => { if (e.data.size > 0) audioChunksRef.current.push(e.data); };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        setVoiceBusy(true);
        try {
          const blob = new Blob(audioChunksRef.current, { type: mr.mimeType || "audio/webm" });
          const fd = new FormData();
          fd.append("widget_key", widgetKey);
          fd.append("audio", blob, "voice.webm");
          const res = await fetch("/api/public/widget-voice-stt", { method: "POST", body: fd });
          if (res.ok) {
            const j = await res.json();
            if (j.text) setInput((v) => (v ? v + " " : "") + j.text);
          }
        } finally {
          setVoiceBusy(false);
          inputRef.current?.focus();
        }
      };
      mr.start();
      setRecording(true);
    } catch (e) {
      console.error("mic error", e);
      setRecording(false);
    }
  };

  const runAction = async (action: any) => {
    if (action.kind === "form") { setFormAction(action); return; }
    try {
      const res = await fetch("/api/public/widget-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          widget_key: widgetKey,
          action_id: action.id,
          session_id: getSessionId(widgetKey),
          payload: {},
        }),
      });
      const j = await res.json().catch(() => ({} as any));
      if (j.redirect_url && /^https?:\/\//i.test(j.redirect_url)) window.open(j.redirect_url, "_top");
      setMessages((prev) => [...prev, {
        id: crypto.randomUUID(), role: "assistant",
        content: action.kind === "webhook" ? `✅ ${action.label} — request sent.` : `Opening ${action.label}…`,
      }]);
    } catch (e) { console.error(e); }
  };

  const requestHuman = async () => {
    if (handoffSent) return;
    setHandoffSent(true);
    const transcript = messages.filter((m) => m.id !== "greet").map((m) => `${m.role}: ${m.content}`).join("\n");
    try {
      await fetch("/api/public/widget-escalate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          widget_key: widgetKey,
          session_id: getSessionId(widgetKey),
          reason: "Visitor pressed 'Talk to human'",
          transcript,
        }),
      });
      setMessages((prev) => [...prev, {
        id: crypto.randomUUID(), role: "assistant",
        content: "✅ A human teammate has been notified and will jump in shortly. Please leave your email if you'd like a reply.",
      }]);
    } catch { setHandoffSent(false); }
  };




  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    const userMsg: Msg = { id: crypto.randomUUID(), role: "user", content: text };
    const asstId = crypto.randomUUID();
    const asst: Msg = { id: asstId, role: "assistant", content: "" };
    const history = messages.filter((m) => m.id !== "greet").concat(userMsg);
    setMessages((prev) => [...prev, userMsg, asst]);
    setInput("");
    setBusy(true);
    const ac = new AbortController();
    abortRef.current = ac;
    // Phase 3/4: stable per-turn client_request_id → server-side idempotency
    // guard (claim_chat_idempotency) so retries/duplicate submits never
    // double-bill AI credits. Reuse userMsg.id so the same user turn always
    // maps to the same key.
    const clientRequestId = userMsg.id;

    try {
      // Always attach a fresh HMAC bootstrap token. Server is in grace mode,
      // so a null token still succeeds today — but shipping it from day one
      // avoids the missing-token log and keeps this call working the day
      // WIDGET_TOKEN_ENFORCE flips to true.
      const doFetch = async (bearer: string | null) => fetch("/api/public/widget-chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
        },
        signal: ac.signal,
        body: JSON.stringify({
          widget_key: widgetKey,
          visitor_message: text,
          session_id: getSessionId(widgetKey),
          history: history.slice(0, -1).map((m) => ({ role: m.role, content: m.content })),
          client_request_id: clientRequestId,
        }),
      });

      let bearer = await ensureFreshToken();
      let res = await doFetch(bearer);
      // Retry once on token-expired (server clock drift or long-idle iframe).
      if (res.status === 401) {
        try {
          const j = (await res.clone().json()) as { error?: string; reason?: string };
          if (j.error === "invalid_widget_token" && (j.reason === "expired" || j.reason === "bad_signature")) {
            bearer = await refreshWidgetToken();
            if (bearer) res = await doFetch(bearer);
          }
        } catch { /* fall through */ }
      }

      if (!res.ok || !res.body) throw new Error(await res.text());
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const events = buf.split("\n\n");
        buf = events.pop() ?? "";
        for (const evt of events) {
          const lines = evt.split("\n");
          const name = lines.find((l) => l.startsWith("event:"))?.slice(6).trim();
          const data = lines.find((l) => l.startsWith("data:"))?.slice(5).trim();
          if (!name || !data) continue;
          if (name === "delta") {
            const { text: d } = JSON.parse(data);
            setMessages((prev) => prev.map((m) => (m.id === asstId ? { ...m, content: m.content + d } : m)));
          }
        }
      }
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
      const msg = err instanceof Error ? err.message : String(err);
      setMessages((prev) => prev.map((m) => (m.id === asstId ? { ...m, content: `⚠️ ${msg}` } : m)));
    } finally {
      setBusy(false);
      abortRef.current = null;
      inputRef.current?.focus();
    }
  };

  const close = () => { try { window.parent?.postMessage({ type: "documind:close" }, "*"); } catch { /* noop */ } };
  const clearChat = () => {
    abortRef.current?.abort();
    setMessages([greet]);
    setConfirmClear(false);
    try { localStorage.removeItem(HIST_KEY(widgetKey)); } catch { /* noop */ }
    inputRef.current?.focus();
  };
  const copyMessage = async (m: Msg) => {
    try {
      await navigator.clipboard.writeText(m.content);
      setCopiedId(m.id);
      setTimeout(() => setCopiedId((v) => (v === m.id ? null : v)), 1400);
    } catch { /* noop */ }
  };
  const scrollBottom = () => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });

  // Theme palette
  const t = useMemo(() => (theme === "light" ? {
    bg: `radial-gradient(1100px 500px at 15% -10%, ${hexToRgba(tint, 0.18)}, transparent 60%),
         radial-gradient(900px 500px at 100% 110%, ${hexToRgba("#22d3ee", 0.14)}, transparent 60%),
         linear-gradient(180deg,#fafbff 0%, #f2f4fb 100%)`,
    surface: "rgba(255,255,255,0.7)",
    surfaceStrong: "rgba(255,255,255,0.85)",
    border: "rgba(15,23,42,0.08)",
    borderStrong: "rgba(15,23,42,0.16)",
    text: "#0f172a",
    textMuted: "rgba(15,23,42,0.62)",
    textFaint: "rgba(15,23,42,0.42)",
    asstBubble: "rgba(255,255,255,0.85)",
    asstBorder: "rgba(15,23,42,0.08)",
    inputBg: "rgba(255,255,255,0.75)",
    ring: hexToRgba(tint, 0.35),
    orb1: hexToRgba(tint, 0.35),
    orb2: "rgba(34,211,238,0.28)",
  } : {
    bg: `radial-gradient(1100px 500px at 15% -10%, ${hexToRgba(tint, 0.28)}, transparent 60%),
         radial-gradient(900px 500px at 100% 110%, rgba(34,211,238,0.18), transparent 60%),
         linear-gradient(180deg,#0a0616 0%, #050308 100%)`,
    surface: "rgba(10,6,22,0.55)",
    surfaceStrong: "rgba(10,6,22,0.75)",
    border: "rgba(255,255,255,0.08)",
    borderStrong: "rgba(255,255,255,0.18)",
    text: "#f5f5f7",
    textMuted: "rgba(245,245,247,0.62)",
    textFaint: "rgba(245,245,247,0.4)",
    asstBubble: "rgba(255,255,255,0.06)",
    asstBorder: "rgba(255,255,255,0.08)",
    inputBg: "rgba(255,255,255,0.05)",
    ring: hexToRgba(tint, 0.55),
    orb1: hexToRgba(tint, 0.5),
    orb2: "rgba(34,211,238,0.3)",
  }), [theme, tint]);

  return (
    <div
      className="relative flex h-dvh flex-col overflow-hidden"
      style={{
        background: t.bg,
        color: t.text,
        fontFamily: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
        transition: "background 0.4s ease, color 0.3s ease",
        paddingTop: "env(safe-area-inset-top, 0px)",
        paddingBottom: "env(safe-area-inset-bottom, 0px)",
      }}
    >
      {/* Ambient orbs */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-16 top-8 h-48 w-48 rounded-full blur-3xl transition-all duration-700"
             style={{ background: t.orb1, opacity: 0.6 }} />
        <div className="absolute -right-12 bottom-16 h-56 w-56 rounded-full blur-3xl transition-all duration-700"
             style={{ background: t.orb2, opacity: 0.55 }} />
      </div>

      {/* Header */}
      <header
        className="relative z-10 flex flex-wrap items-center gap-x-2 gap-y-2 px-3 py-3 sm:gap-3 sm:px-4"
        style={{
          background: t.surface,
          borderBottom: `1px solid ${t.border}`,
          backdropFilter: "blur(20px) saturate(140%)",
          WebkitBackdropFilter: "blur(20px) saturate(140%)",
        }}
      >
        <div className="relative shrink-0">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-2xl text-white shadow-lg overflow-hidden"
            style={{
              background: `linear-gradient(135deg, ${tint}, #22d3ee)`,
              boxShadow: `0 8px 24px ${hexToRgba(tint, 0.45)}`,
            }}
          >
            <img src="/favicon.png" alt="" width={28} height={28} style={{ width: 28, height: 28, objectFit: "contain" }} />
          </div>
          <span
            className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full"
            style={{ background: "#10b981", border: `2px solid ${theme === "light" ? "#fff" : "#0a0616"}` }}
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold" style={{ color: t.text }}>{bot_name}</div>
          <div className="flex items-center gap-1.5 text-[11px]" style={{ color: t.textMuted }}>
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Online · usually replies instantly
          </div>
        </div>

        <HeaderBtn onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                   ariaLabel={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} t={t}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={theme}
              initial={{ rotate: -90, opacity: 0, scale: 0.6 }}
              animate={{ rotate: 0, opacity: 1, scale: 1 }}
              exit={{ rotate: 90, opacity: 0, scale: 0.6 }}
              transition={{ duration: 0.2 }}
              className="grid place-items-center"
            >
              {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
            </motion.span>
          </AnimatePresence>
        </HeaderBtn>

        {voice_enabled && (
          <HeaderBtn onClick={() => setTtsEnabled((v) => !v)} ariaLabel={ttsEnabled ? "Mute voice" : "Enable voice"} t={t}>
            {ttsEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
          </HeaderBtn>
        )}

        {escalation_enabled && (
          <HeaderBtn onClick={requestHuman} ariaLabel={handoffSent ? "Human notified" : "Talk to a human"} t={t}>
            <LifeBuoy size={15} style={{ color: handoffSent ? "#10b981" : undefined }} />
          </HeaderBtn>
        )}

        <HeaderBtn onClick={() => setConfirmClear(true)} ariaLabel="Clear conversation" t={t}>
          <Trash2 size={15} />
        </HeaderBtn>


        <HeaderBtn onClick={() => setExpanded((v) => !v)} ariaLabel={expanded ? "Collapse" : "Expand"} t={t}
                   className="hidden sm:flex">
          {expanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </HeaderBtn>

        <HeaderBtn onClick={close} ariaLabel="Close chat" t={t}>
          <X size={16} />
        </HeaderBtn>
      </header>

      {/* Proactive nudge banner */}
      <AnimatePresence>
        {activeNudge && (
          <motion.div
            initial={{ y: -20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -20, opacity: 0 }}
            className="relative z-20 mx-3 mt-2 rounded-2xl border p-3 sm:mx-4"
            style={{
              background: `linear-gradient(135deg, ${hexToRgba(tint, 0.22)}, ${hexToRgba("#22d3ee", 0.14)})`,
              borderColor: t.borderStrong,
              color: t.text,
            }}
          >
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
              <div className="min-w-0">
                <div className="text-[13px] font-semibold">{activeNudge.title}</div>
                <div className="mt-0.5 text-xs" style={{ color: t.textMuted }}>{activeNudge.message}</div>
                {activeNudge.cta_url && activeNudge.cta_label && (
                  <a
                    href={activeNudge.cta_url}
                    target="_top"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                    style={{ background: tint, color: "#0a0a0f" }}
                  >
                    {activeNudge.cta_label} →
                  </a>
                )}
              </div>
              <button
                onClick={() => setActiveNudge(null)}
                aria-label="Dismiss"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg hover:bg-foreground/10"
                style={{ color: t.textMuted }}
              >
                <X size={14} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>



      {/* Messages */}
      <div
        ref={scrollRef}
        className="relative z-10 flex-1 space-y-3 overflow-y-auto px-3 py-4 sm:px-4"
        style={{ scrollbarGutter: "stable" }}
      >
        <AnimatePresence initial={false}>
          {messages.map((m) => {
            const isUser = m.role === "user";
            return (
              <motion.div
                key={m.id}
                layout
                initial={{ opacity: 0, y: 10, scale: 0.98, filter: "blur(4px)" }}
                animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className={`group flex gap-2 ${isUser ? "flex-row-reverse" : ""}`}
              >
                {!isUser && (
                  <div
                    className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-white"
                    style={{ background: `linear-gradient(135deg, ${tint}, #22d3ee)` }}
                  >
                    <Sparkles size={12} />
                  </div>
                )}
                <div className={`flex max-w-[85%] flex-col ${isUser ? "items-end" : "items-start"}`}>
                  <div
                    className="whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed"
                    style={
                      isUser
                        ? {
                            background: `linear-gradient(135deg, ${tint}, ${hexToRgba(tint, 0.85)})`,
                            color: "#fff",
                            borderBottomRightRadius: 6,
                            boxShadow: `0 6px 20px ${hexToRgba(tint, 0.35)}`,
                          }
                        : {
                            background: t.asstBubble,
                            border: `1px solid ${t.asstBorder}`,
                            backdropFilter: "blur(14px)",
                            WebkitBackdropFilter: "blur(14px)",
                            borderBottomLeftRadius: 6,
                            color: t.text,
                          }
                    }
                  >
                    {m.content || (busy && !isUser ? <TypingDots tint={tint} /> : "…")}
                  </div>
                  {m.content && !isUser && m.id !== "greet" && (
                    <button
                      onClick={() => copyMessage(m)}
                      className="mt-1 flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] opacity-0 transition-all hover:bg-black/5 group-hover:opacity-100 dark:hover:bg-foreground/10"
                      style={{ color: t.textFaint }}
                      aria-label="Copy message"
                    >
                      {copiedId === m.id ? <><Check size={10} /> Copied</> : <><Copy size={10} /> Copy</>}
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* Scroll-to-bottom */}
      <AnimatePresence>
        {showScrollBtn && (
          <motion.button
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
            onClick={scrollBottom}
            className="absolute z-20 flex h-8 w-8 items-center justify-center rounded-full shadow-lg"
            style={{
              right: 16,
              bottom: 96,
              background: t.surfaceStrong,
              border: `1px solid ${t.border}`,
              color: t.text,
              backdropFilter: "blur(16px)",
              WebkitBackdropFilter: "blur(16px)",
            }}
            aria-label="Scroll to latest"
          >
            <ChevronDown size={16} />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Action strip */}
      {(() => {
        const recent = messages.slice(-4).map((m) => m.content.toLowerCase()).join(" ");
        const visible = (actions as any[]).filter((a) => a.always_show || (a.trigger_phrases ?? []).some((p: string) => recent.includes(p.toLowerCase())));
        if (!visible.length) return null;
        return (
          <div
            className="relative z-10 flex flex-wrap gap-1.5 px-3 pb-1 pt-2"
            style={{ background: t.surface, borderTop: `1px solid ${t.border}` }}
          >
            {visible.slice(0, 4).map((a) => (
              <button
                key={a.id}
                onClick={() => runAction(a)}
                className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all hover:scale-[1.03]"
                style={{
                  background: hexToRgba(tint, 0.12),
                  borderColor: hexToRgba(tint, 0.35),
                  color: t.text,
                }}
              >
                {a.label}
                {(a.kind === "booking" || a.kind === "link") && <ExternalLink size={10} />}
              </button>
            ))}
          </div>
        );
      })()}

      {/* Composer */}
      <div
        className="relative z-10 px-3 pb-3 pt-2"
        style={{
          background: t.surface,
          borderTop: `1px solid ${t.border}`,
          backdropFilter: "blur(20px) saturate(140%)",
          WebkitBackdropFilter: "blur(20px) saturate(140%)",
        }}
      >
        <div
          className="flex items-end gap-2 rounded-2xl px-2 py-1.5 transition-all"
          style={{
            background: t.inputBg,
            border: `1px solid ${t.border}`,
            boxShadow: `inset 0 1px 0 ${theme === "light" ? "rgba(255,255,255,.6)" : "rgba(255,255,255,.05)"}`,
          }}
        >
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
            placeholder={recording ? "Listening…" : voiceBusy ? "Transcribing…" : "Type your message…"}
            rows={1}
            className="flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none"
            style={{ maxHeight: 140, color: t.text, caretColor: tint }}
          />
          {voice_enabled && (
            <button
              onClick={toggleRecord}
              disabled={voiceBusy}
              aria-label={recording ? "Stop recording" : "Start voice input"}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-all hover:scale-105 active:scale-95 disabled:opacity-50"
              style={{
                background: recording ? "#ef4444" : "transparent",
                color: recording ? "#fff" : t.textMuted,
                border: `1px solid ${recording ? "transparent" : t.border}`,
              }}
            >
              {voiceBusy ? <Loader2 size={15} className="animate-spin" /> : recording ? <MicOff size={15} /> : <Mic size={15} />}
            </button>
          )}
          <button
            onClick={send}
            disabled={busy || !input.trim()}
            aria-label="Send message"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white transition-all hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
            style={{
              background: `linear-gradient(135deg, ${tint}, #22d3ee)`,
              boxShadow: `0 6px 18px ${hexToRgba(tint, 0.5)}`,
            }}
          >
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
          </button>
        </div>
        <div className="mt-1.5 flex items-center justify-center gap-2 text-[10px]" style={{ color: t.textFaint }}>
          {!hide_branding && (
            <>Powered by <span style={{ color: t.textMuted }}>DocuMind AI</span> ·</>
          )}
          <button
            type="button"
            onClick={() => { setDdrOpen(true); setDdrDone(null); }}
            className="underline hover:no-underline"
            style={{ color: t.textFaint }}
          >
            Request data deletion
          </button>
        </div>
      </div>

      {/* Data deletion request dialog */}
      <AnimatePresence>
        {ddrOpen && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex items-center justify-center p-4"
            style={{ background: "rgba(0,0,0,0.55)" }}
            onClick={() => !ddrBusy && setDdrOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 10 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl p-4 shadow-xl"
              style={{ background: t.bg, color: t.text, border: `1px solid ${t.border}` }}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold">Request my data deletion</div>
                  <div className="mt-1 text-xs" style={{ color: t.textMuted }}>
                    Under GDPR you can request permanent erasure of all personal data linked to your email.
                  </div>
                </div>
                <button onClick={() => !ddrBusy && setDdrOpen(false)} aria-label="Close" style={{ color: t.textMuted }}>
                  <X size={16} />
                </button>
              </div>
              {ddrDone === "ok" ? (
                <div className="mt-4 rounded-lg p-3 text-xs" style={{ background: t.surface, color: t.text }}>
                  ✅ Request submitted. Check your inbox for confirmation. The project operator will review it.
                </div>
              ) : (
                <div className="mt-3 space-y-2">
                  <input
                    type="email"
                    value={ddrEmail}
                    onChange={(e) => setDdrEmail(e.target.value)}
                    placeholder="Your email"
                    className="w-full rounded-lg px-3 py-2 text-sm outline-none"
                    style={{ background: t.surface, color: t.text, border: `1px solid ${t.border}` }}
                  />
                  <textarea
                    value={ddrReason}
                    onChange={(e) => setDdrReason(e.target.value)}
                    rows={2}
                    maxLength={500}
                    placeholder="Reason (optional)"
                    className="w-full rounded-lg px-3 py-2 text-sm outline-none resize-none"
                    style={{ background: t.surface, color: t.text, border: `1px solid ${t.border}` }}
                  />
                  {ddrDone && ddrDone !== "ok" && (
                    <div className="text-xs" style={{ color: "#f87171" }}>{ddrDone}</div>
                  )}
                  <button
                    disabled={ddrBusy || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ddrEmail)}
                    onClick={async () => {
                      setDdrBusy(true); setDdrDone(null);
                      try {
                        const res = await fetch("/api/public/data-deletion-request", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ widget_key: widgetKey, visitor_email: ddrEmail.trim(), reason: ddrReason.trim() }),
                        });
                        const json = await res.json().catch(() => ({}));
                        if (!res.ok) throw new Error(json.error || "Failed to submit");
                        setDdrDone("ok"); setDdrEmail(""); setDdrReason("");
                      } catch (e: any) {
                        setDdrDone(e.message || "Failed to submit");
                      } finally { setDdrBusy(false); }
                    }}
                    className="w-full rounded-lg py-2 text-sm font-semibold disabled:opacity-50"
                    style={{ background: tint, color: "#fff" }}
                  >
                    {ddrBusy ? "Submitting…" : "Submit request"}
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Form action dialog */}
      <AnimatePresence>
        {formAction && (
          <ActionFormDialog
            action={formAction}
            t={t}
            tint={tint}
            onClose={() => setFormAction(null)}
            onSubmit={async (payload) => {
              try {
                await fetch("/api/public/widget-action", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    widget_key: widgetKey,
                    action_id: formAction.id,
                    session_id: getSessionId(widgetKey),
                    payload,
                  }),
                });
                setMessages((prev) => [...prev, {
                  id: crypto.randomUUID(), role: "assistant",
                  content: `✅ Thanks! Your ${formAction.label.toLowerCase()} request has been received.`,
                }]);
              } finally { setFormAction(null); }
            }}
          />
        )}
      </AnimatePresence>


      {/* Clear-chat confirm dialog */}
      <AnimatePresence>
        {confirmClear && (
          <motion.div
            className="absolute inset-0 z-30 flex items-center justify-center px-6"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{ background: theme === "light" ? "rgba(15,23,42,0.35)" : "rgba(0,0,0,0.55)", backdropFilter: "blur(6px)" }}
            onClick={() => setConfirmClear(false)}
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-xs rounded-2xl p-5 shadow-2xl"
              style={{
                background: t.surfaceStrong,
                border: `1px solid ${t.borderStrong}`,
                backdropFilter: "blur(24px) saturate(160%)",
                WebkitBackdropFilter: "blur(24px) saturate(160%)",
                color: t.text,
              }}
            >
              <div className="mb-1 flex items-center gap-2 text-sm font-semibold">
                <RotateCcw size={14} /> Clear conversation?
              </div>
              <p className="mb-4 text-xs" style={{ color: t.textMuted }}>
                This will remove all messages in this chat. This cannot be undone.
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setConfirmClear(false)}
                  className="flex-1 rounded-xl px-3 py-2 text-xs font-medium transition-colors"
                  style={{ background: "transparent", border: `1px solid ${t.border}`, color: t.text }}
                >
                  Cancel
                </button>
                <button
                  onClick={clearChat}
                  className="flex-1 rounded-xl px-3 py-2 text-xs font-semibold text-white transition-all hover:brightness-110"
                  style={{ background: `linear-gradient(135deg, ${tint}, #22d3ee)`, boxShadow: `0 6px 18px ${hexToRgba(tint, 0.4)}` }}
                >
                  Clear chat
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function HeaderBtn({
  children, onClick, ariaLabel, t, className = "",
}: {
  children: React.ReactNode; onClick: () => void; ariaLabel: string;
  t: { text: string; textMuted: string; border: string };
  className?: string;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={ariaLabel}
      title={ariaLabel}
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-all hover:scale-105 active:scale-95 ${className}`}
      style={{
        color: t.textMuted,
        border: `1px solid transparent`,
      }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLButtonElement).style.background = "rgba(127,127,127,0.14)";
        (e.currentTarget as HTMLButtonElement).style.color = t.text;
        (e.currentTarget as HTMLButtonElement).style.borderColor = t.border;
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLButtonElement).style.background = "transparent";
        (e.currentTarget as HTMLButtonElement).style.color = t.textMuted;
        (e.currentTarget as HTMLButtonElement).style.borderColor = "transparent";
      }}
    >
      {children}
    </button>
  );
}

function TypingDots({ tint }: { tint: string }) {
  return (
    <span className="inline-flex items-center gap-1 py-1" aria-label="Assistant is typing">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="inline-block h-1.5 w-1.5 rounded-full"
          style={{ background: tint, animation: `dm-typing 1.2s ${i * 0.15}s ease-in-out infinite` }}
        />
      ))}
      <style>{`@keyframes dm-typing { 0%,60%,100%{transform:translateY(0);opacity:.4} 30%{transform:translateY(-3px);opacity:1} }`}</style>
    </span>
  );
}

function ActionFormDialog({
  action, t, tint, onClose, onSubmit,
}: {
  action: any;
  t: any;
  tint: string;
  onClose: () => void;
  onSubmit: (payload: Record<string, string>) => Promise<void> | void;
}) {
  const fields = (action.fields as any[]) ?? [];
  const [values, setValues] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  return (
    <motion.div
      className="absolute inset-0 z-40 flex items-center justify-center px-4"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      style={{ background: "rgba(0,0,0,0.55)", backdropFilter: "blur(6px)" }}
      onClick={onClose}
    >
      <motion.div
        onClick={(e) => e.stopPropagation()}
        initial={{ opacity: 0, y: 16, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98 }}
        className="w-full max-w-sm rounded-2xl p-5 shadow-2xl"
        style={{
          background: t.surfaceStrong, border: `1px solid ${t.borderStrong}`,
          backdropFilter: "blur(24px)", color: t.text,
        }}
      >
        <div className="mb-1 text-sm font-semibold">{action.label}</div>
        {action.description && <p className="mb-3 text-xs" style={{ color: t.textMuted }}>{action.description}</p>}
        <div className="space-y-2">
          {fields.map((f) => (
            <div key={f.name}>
              <label className="mb-1 block text-[11px] font-medium" style={{ color: t.textMuted }}>
                {f.label}{f.required && <span style={{ color: "#ef4444" }}> *</span>}
              </label>
              {f.type === "textarea" ? (
                <textarea
                  required={f.required} rows={3}
                  value={values[f.name] ?? ""}
                  onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
                  className="w-full rounded-lg border px-2.5 py-2 text-sm outline-none"
                  style={{ background: t.inputBg, borderColor: t.border, color: t.text }}
                />
              ) : (
                <input
                  type={f.type || "text"} required={f.required}
                  value={values[f.name] ?? ""}
                  onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
                  className="w-full rounded-lg border px-2.5 py-2 text-sm outline-none"
                  style={{ background: t.inputBg, borderColor: t.border, color: t.text }}
                />
              )}
            </div>
          ))}
        </div>
        <div className="mt-4 flex gap-2">
          <button onClick={onClose} className="flex-1 rounded-xl px-3 py-2 text-xs font-medium"
                  style={{ border: `1px solid ${t.border}`, color: t.text }}>
            Cancel
          </button>
          <button
            onClick={async () => {
              const missing = fields.find((f) => f.required && !(values[f.name] ?? "").trim());
              if (missing) return;
              setSubmitting(true);
              try { await onSubmit(values); } finally { setSubmitting(false); }
            }}
            disabled={submitting}
            className="flex-1 rounded-xl px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
            style={{ background: `linear-gradient(135deg, ${tint}, #22d3ee)` }}
          >
            {submitting ? "Sending…" : "Submit"}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
