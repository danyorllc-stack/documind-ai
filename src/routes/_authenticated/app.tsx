import { createFileRoute, Link, useNavigate, redirect, isRedirect } from "@tanstack/react-router";
import { listPendingDocuments } from "@/lib/legal.functions";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { motion, AnimatePresence } from "framer-motion";
import {
  Database, Sliders, Palette, Code2, MessageSquare, Users, Settings,
  Plus, LogOut, ChevronDown, Copy, Check, RefreshCw, Loader2, Trash2, X, Send,
  Upload as UploadIcon, FileText, CheckCircle2, AlertCircle, Sparkles,
  UserPlus, TrendingDown, Zap, Shield, Webhook, Download, Menu, Bell,
  Zap as ZapIcon, LifeBuoy, Mic, ExternalLink, Save, Bot, Rocket,
  FlaskConical, Radar, Layers, Cpu, Route as RouteIcon,
} from "lucide-react";
import logoUrl from "@/assets/logo.png";
import { ThemeToggle } from "@/components/theme/ThemeProvider";
import { supabase } from "@/integrations/supabase/client";
import { useDropzone } from "react-dropzone";
import {
  listWorkspaces, createWorkspace, renameWorkspace, rotateWidgetKey,
  getWidgetSettings, updateWidgetSettings, listDocuments, deleteDocument,
  rotateWidgetSigningSecret, getWidgetSigningSecret,

  listMembers, inviteMember, revokeInvite, removeMember, listInvites, listChatLogs,
  listLeads, deleteLead, listUnansweredQuestions, getInsightsMetrics,
  listNudges, upsertNudge, deleteNudge,
  listActions, upsertAction, deleteAction,
  listEscalations, resolveEscalation,
  listAgents, upsertAgent, deleteAgent,
  getAnswerCacheStats, clearAnswerCache,
} from "@/lib/workspace.functions";
import { useCurrentWorkspaceId } from "@/hooks/use-workspace";

import { UpgradePanel } from "@/components/admin/UpgradePanel";

import { cn } from "@/lib/utils";
import { Citation, type CitationPill } from "@/components/documind/Citation";
import { MessageContent } from "@/components/documind/MessageContent";

export const Route = createFileRoute("/_authenticated/app")({
  head: () => ({ meta: [{ title: "Dashboard — DocuMind AI" }, { name: "robots", content: "noindex" }] }),
  // Client-side enforcement — server middleware `requireSupabaseAuthAccepted`
  // is the authoritative gate; this just gives a nicer UX before the first RPC.
  beforeLoad: async () => {
    try {
      const pending = await listPendingDocuments();
      if (pending.length > 0) throw redirect({ to: "/onboarding" });
    } catch (e: any) {
      if (isRedirect(e)) throw e;
      // If the acceptance check itself failed with LEGAL_ACCEPTANCE_REQUIRED
      // (e.g. race), still route to onboarding rather than crashing the page.
      if (e?.message === "LEGAL_ACCEPTANCE_REQUIRED" || e?.code === "LEGAL_ACCEPTANCE_REQUIRED") {
        throw redirect({ to: "/onboarding" });
      }
      // Otherwise swallow — server middleware remains the authoritative gate.
    }
  },
  component: Dashboard,
});

/**
 * Neutralize CSV formula-injection: cells that begin with =, +, -, @, tab, or
 * CR are treated as formulas by Excel/Sheets. Prefix with a single quote and
 * wrap per RFC 4180 (double-quote + escape embedded quotes).
 */
function csvCell(value: unknown): string {
  const raw = value == null ? "" : String(value);
  const needsPrefix = /^[=+\-@\t\r]/.test(raw);
  const safe = needsPrefix ? "'" + raw : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

type Tab = "knowledge" | "playground" | "tuning" | "appearance" | "embed" | "logs" | "leads" | "insights" | "nudges" | "actions" | "escalations" | "voice" | "team" | "settings" | "agents" | "cache" | "billing";


function Dashboard() {
  const [tab, setTab] = useState<Tab>("knowledge");
  const [navOpen, setNavOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const [wsId, setWsId] = useCurrentWorkspaceId();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [userEmail, setUserEmail] = useState<string>("");

  useEffect(() => {
    let mounted = true;
    supabase.auth.getUser().then(({ data }) => {
      if (mounted) setUserEmail(data.user?.email ?? "");
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setUserEmail(session?.user?.email ?? "");
    });
    return () => { mounted = false; sub.subscription.unsubscribe(); };
  }, []);

  const listWs = useServerFn(listWorkspaces);
  const workspacesQ = useQuery({
    queryKey: ["workspaces"],
    queryFn: () => listWs(),
    retry: (count, err: any) => {
      if (err?.message === "LEGAL_ACCEPTANCE_REQUIRED") return false;
      return count < 2;
    },
  });

  // Safety net: if any protected query surfaces LEGAL_ACCEPTANCE_REQUIRED
  // (e.g. race between beforeLoad and a cached refetch), route to onboarding.
  useEffect(() => {
    const err: any = workspacesQ.error;
    if (err && (err.message === "LEGAL_ACCEPTANCE_REQUIRED" || err.code === "LEGAL_ACCEPTANCE_REQUIRED")) {
      navigate({ to: "/onboarding" });
    }
  }, [workspacesQ.error, navigate]);

  const workspaces = (workspacesQ.data ?? []) as any[];
  const current = useMemo(() => workspaces.find((w: any) => w.id === wsId) ?? workspaces[0], [workspaces, wsId]);

  useEffect(() => {
    if (workspaces.length > 0 && (!wsId || !workspaces.find((w: any) => w.id === wsId))) {
      setWsId(workspaces[0].id);
    }
  }, [workspaces, wsId, setWsId]);

  const signOut = async () => {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut({ scope: "global" });
    navigate({ to: "/auth", replace: true });
  };

  if (workspacesQ.isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--violet)]" />
      </div>
    );
  }

  if (!current) return <FirstWorkspaceCreate onCreated={(id: string) => { setWsId(id); qc.invalidateQueries({ queryKey: ["workspaces"] }); }} signOut={signOut} />;

  const tabs: { key: Tab; label: string; icon: any; group?: string; color: string }[] = [
    { key: "knowledge", label: "Knowledge Base", icon: Database, group: "Content", color: "#8b5cf6" },
    { key: "agents", label: "Agents", icon: Bot, group: "Content", color: "#06b6d4" },
    { key: "playground", label: "AI Playground", icon: FlaskConical, group: "Content", color: "#ec4899" },
    { key: "leads", label: "Leads", icon: UserPlus, group: "Growth", color: "#22c55e" },
    { key: "insights", label: "Insights", icon: TrendingDown, group: "Growth", color: "#f59e0b" },
    { key: "cache", label: "Answer Cache", icon: Rocket, group: "Growth", color: "#ef4444" },
    { key: "nudges", label: "Proactive Nudges", icon: Bell, group: "Engagement", color: "#eab308" },
    { key: "actions", label: "Actions", icon: ZapIcon, group: "Engagement", color: "#f97316" },
    { key: "escalations", label: "Escalations", icon: LifeBuoy, group: "Engagement", color: "#f43f5e" },
    { key: "voice", label: "Voice & Escalation", icon: Mic, group: "Engagement", color: "#a855f7" },
    { key: "tuning", label: "AI Tuning", icon: Sliders, group: "Configure", color: "#0ea5e9" },
    { key: "appearance", label: "Appearance", icon: Palette, group: "Configure", color: "#14b8a6" },
    { key: "embed", label: "Embed & Security", icon: Shield, group: "Configure", color: "#10b981" },
    { key: "logs", label: "Chat Logs", icon: MessageSquare, group: "Configure", color: "#3b82f6" },
    { key: "team", label: "Team", icon: Users, group: "Configure", color: "#d946ef" },
    { key: "billing", label: "Plan & Upgrade", icon: Sparkles, group: "Configure", color: "#a855f7" },
    { key: "settings", label: "Settings", icon: Settings, group: "Configure", color: "#94a3b8" },
  ];


  const activeTab = tabs.find((t) => t.key === tab);

  const SidebarContent = (
    <>
      <header className="flex items-center justify-between border-b border-foreground/10 px-5 py-4">
        <Link to="/" className="flex items-center gap-2" onClick={() => setNavOpen(false)}>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl glow-violet overflow-hidden">
            <img src={logoUrl} alt="DocuMind AI" width={36} height={36} className="h-9 w-9 object-contain" />
          </div>
          <span className="text-sm font-semibold text-gradient">DocuMind AI</span>
        </Link>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <button
            onClick={() => setNavOpen(false)}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-lg hover:bg-foreground/5 md:hidden"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </header>

      <WorkspaceSwitcher
        workspaces={workspaces}
        current={current}
        onSelect={setWsId}
        onCreated={() => qc.invalidateQueries({ queryKey: ["workspaces"] })}
      />

      {(current?.role === "owner" || current?.role === "admin") && (
        <div className="px-3 pb-2">
          <Link
            to="/enterprise"
            onClick={() => setNavOpen(false)}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
          >
            <Rocket className="h-4 w-4 text-[var(--violet)]" />
            <span>Enterprise</span>
          </Link>
        </div>
      )}



      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {Array.from(new Set(tabs.map((t) => t.group ?? ""))).map((group, gi) => (
          <div key={group} className="space-y-1">
            {group && (
              <div className="flex items-center gap-2 px-3 pb-1.5 pt-0.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/60">
                  {group}
                </p>
                <div className="h-px flex-1 bg-gradient-to-r from-foreground/10 to-transparent" />
              </div>
            )}
            {tabs.filter((t) => (t.group ?? "") === group).map((t) => {
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  onClick={() => { setTab(t.key); setNavOpen(false); }}
                  className={cn(
                    "group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200 min-h-[42px]",
                    active
                      ? "bg-gradient-to-r from-[color-mix(in_oklab,var(--violet)_22%,transparent)] to-[color-mix(in_oklab,var(--cyan)_10%,transparent)] text-foreground shadow-[inset_0_1px_0_color-mix(in_oklab,var(--violet)_30%,transparent)]"
                      : "text-muted-foreground hover:translate-x-0.5 hover:bg-foreground/[0.05] hover:text-foreground",
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="activeTabIndicator"
                      className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-gradient-to-b from-[var(--violet)] to-[var(--cyan)] shadow-[0_0_10px_color-mix(in_oklab,var(--violet)_60%,transparent)]"
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    />
                  )}
                  <span className={cn(
                    "grid h-7 w-7 shrink-0 place-items-center rounded-lg transition-all",
                    active
                      ? "bg-gradient-to-br from-[var(--violet)]/25 to-[var(--cyan)]/15 ring-1 ring-[var(--violet)]/30"
                      : "bg-foreground/[0.03] group-hover:bg-foreground/[0.07]"
                  )}>
                    <t.icon className="h-3.5 w-3.5 transition-colors" style={{ color: t.color }} />
                  </span>
                  <span className="truncate">{t.label}</span>
                  {active && (
                    <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[var(--cyan)] shadow-[0_0_8px_var(--cyan)]" />
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>



      <div className="border-t border-foreground/10 px-3 py-3 space-y-1">
        {userEmail && (
          <>
            <button
              onClick={() => setUserMenuOpen((o) => !o)}
              aria-expanded={userMenuOpen}
              className="flex w-full items-center gap-2.5 rounded-xl bg-foreground/[0.03] px-3 py-2.5 ring-1 ring-foreground/5 transition-colors hover:bg-foreground/[0.06]"
            >
              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] text-[11px] font-bold text-[var(--primary-foreground)]">
                {userEmail.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1 text-left">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground/70">Signed in as</div>
                <div className="truncate text-xs font-medium" title={userEmail}>{userEmail}</div>
              </div>
              <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", userMenuOpen && "rotate-180")} />
            </button>
            <AnimatePresence initial={false}>
              {userMenuOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="overflow-hidden"
                >
                  <button
                    onClick={signOut}
                    className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground min-h-[44px]"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Sign out</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}
      </div>

    </>
  );

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden">
      {/* Desktop sidebar */}
      <aside className="glass-strong hidden w-72 shrink-0 flex-col border-r border-foreground/10 md:flex">
        {SidebarContent}
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {navOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setNavOpen(false)}
              className="fixed inset-0 z-40 bg-black/70 backdrop-blur-md md:hidden"
            />
            <motion.aside
              initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 32, stiffness: 320, mass: 0.7 }}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.15}
              onDragEnd={(_, info) => { if (info.offset.x < -60) setNavOpen(false); }}
              className="glass-strong fixed inset-y-0 left-0 z-50 flex w-[min(86vw,20rem)] flex-col border-r border-foreground/10 shadow-[8px_0_40px_-10px_rgba(0,0,0,0.6)] md:hidden"
            >
              <div className="pointer-events-none absolute inset-y-0 -right-px w-px bg-gradient-to-b from-transparent via-[var(--violet)]/40 to-transparent" />
              <div className="pointer-events-none absolute right-2 top-1/2 h-14 w-1 -translate-y-1/2 rounded-full bg-foreground/15" />
              {SidebarContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Mobile top bar */}
        <div className="glass-subtle sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-foreground/10 px-3 py-2 md:hidden">
          <button
            onClick={() => setNavOpen(true)}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-foreground/[0.03] ring-1 ring-foreground/10 transition-colors hover:bg-foreground/[0.08]"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex min-w-0 flex-1 flex-col items-center">
            <div className="flex min-w-0 items-center gap-1.5">
              {activeTab && <activeTab.icon className="h-3.5 w-3.5 shrink-0" style={{ color: activeTab.color }} />}
              <span className="truncate text-sm font-semibold">{activeTab?.label}</span>
            </div>
            {userEmail && (
              <span className="mt-0.5 max-w-full truncate text-[10px] text-muted-foreground/80" title={userEmail}>{userEmail}</span>
            )}
          </div>
          <div className="grid h-11 w-11 shrink-0 place-items-center">
            {userEmail && (
              <div className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] text-[10px] font-bold text-[var(--primary-foreground)]" title={userEmail}>
                {userEmail.slice(0, 2).toUpperCase()}
              </div>
            )}
          </div>
        </div>


        <AnimatePresence mode="wait">
          <motion.div
            key={tab + current.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="h-full overflow-y-auto"
          >
            {tab === "knowledge" && <KnowledgePane workspaceId={current.id} />}
            {tab === "leads" && <LeadsPane workspaceId={current.id} canManage={current.role !== "member"} />}
            {tab === "insights" && <InsightsPane workspaceId={current.id} />}
            {tab === "cache" && <CachePane workspaceId={current.id} canManage={current.role !== "member"} />}
            {tab === "agents" && <AgentsPane workspaceId={current.id} canEdit={current.role !== "member"} />}
            {tab === "playground" && <PlaygroundPane workspace={current} />}
            {tab === "nudges" && <NudgesPane workspaceId={current.id} canEdit={current.role !== "member"} />}
            {tab === "actions" && <ActionsPane workspaceId={current.id} canEdit={current.role !== "member"} />}
            {tab === "escalations" && <EscalationsPane workspaceId={current.id} canManage={current.role !== "member"} />}
            {tab === "voice" && <VoiceEscalationPane workspaceId={current.id} canEdit={current.role !== "member"} />}
            {tab === "tuning" && <TuningPane workspaceId={current.id} canEdit={current.role !== "member"} />}
            {tab === "appearance" && <AppearancePane workspaceId={current.id} canEdit={current.role !== "member"} />}
            {tab === "embed" && <EmbedPane workspace={current} canEdit={current.role !== "member"} />}
            {tab === "logs" && <LogsPane workspaceId={current.id} />}
            {tab === "team" && <TeamPane workspaceId={current.id} canManage={current.role !== "member"} />}
            {tab === "billing" && <UpgradePanel workspaceId={current.id} canSubmit={current.role === "owner"} defaultEmail={userEmail} />}
            {tab === "settings" && <SettingsPane workspace={current} canEdit={current.role !== "member"} onChange={() => qc.invalidateQueries({ queryKey: ["workspaces"] })} />}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}

/* -------------------- WORKSPACE SWITCHER -------------------- */

function WorkspaceSwitcher({ workspaces, current, onSelect, onCreated }: any) {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const create = useServerFn(createWorkspace);

  const submit = async () => {
    if (!name.trim()) return;
    await create({ data: { company_name: name.trim() } });
    setName("");
    setCreating(false);
    setOpen(false);
    onCreated();
  };

  return (
    <div className="relative px-3 py-3">
      <button
        onClick={() => setOpen((o) => !o)}
        className="glass flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition-all hover:border-[var(--violet)]/40"
      >
        <div className="min-w-0">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Workspace</div>
          <div className="truncate text-sm font-medium">{current.company_name}</div>
        </div>
        <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="glass-strong absolute left-3 right-3 top-full z-20 mt-1 rounded-xl p-1.5">
          {workspaces.map((w: any) => (
            <button
              key={w.id}
              onClick={() => { onSelect(w.id); setOpen(false); }}
              className={cn(
                "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-foreground/5",
                w.id === current.id && "bg-[color-mix(in_oklab,var(--violet)_15%,transparent)]",
              )}
            >
              <span className="flex-1 truncate">{w.company_name}</span>
              <span className="text-[10px] uppercase tracking-widest text-muted-foreground">{w.role}</span>
            </button>
          ))}
          {!creating ? (
            <button
              onClick={() => setCreating(true)}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-[var(--cyan)] hover:bg-foreground/5"
            >
              <Plus className="h-4 w-4" /> New workspace
            </button>
          ) : (
            <div className="flex gap-1 p-1">
              <input
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && submit()}
                placeholder="Company name"
                className="flex-1 rounded-lg border border-foreground/10 bg-foreground/5 px-2.5 py-1.5 text-sm outline-none"
              />
              <button onClick={submit} className="rounded-lg bg-[var(--violet)] px-2 text-xs font-semibold text-[var(--primary-foreground)]">
                Add
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* -------------------- KNOWLEDGE -------------------- */

function KnowledgePane({ workspaceId }: { workspaceId: string }) {
  const qc = useQueryClient();
  const list = useServerFn(listDocuments);
  const del = useServerFn(deleteDocument);
  const [uploading, setUploading] = useState(0);
  const [uploads, setUploads] = useState<Array<{ id: string; name: string; pct: number; status: "uploading" | "processing" | "done" | "error" }>>([]);
  const [urlInput, setUrlInput] = useState("");
  const [urlBusy, setUrlBusy] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [crawlUrl, setCrawlUrl] = useState("");
  const [crawlLimit, setCrawlLimit] = useState(10);
  const [crawlBusy, setCrawlBusy] = useState(false);
  const [crawlError, setCrawlError] = useState<string | null>(null);
  const [crawlResult, setCrawlResult] = useState<string | null>(null);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [bulkBusy, setBulkBusy] = useState(false);


  const docsQ = useQuery({
    queryKey: ["docs", workspaceId],
    queryFn: () => list({ data: { workspaceId } }),
    refetchInterval: (q) => {
      const rows = (q.state.data as any[]) ?? [];
      return rows.some((d) => d.status !== "ready" && d.status !== "error") ? 1500 : 8000;
    },
  });

  const onDrop = async (files: File[]) => {
    for (const file of files) {
      const id = `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setUploading((n) => n + 1);
      setUploads((u) => [...u, { id, name: file.name, pct: 0, status: "uploading" }]);
      try {
        const { data: sess } = await supabase.auth.getSession();
        const token = sess.session?.access_token;
        const fd = new FormData();
        fd.append("file", file);
        fd.append("workspace_id", workspaceId);
        await new Promise<void>((resolve) => {
          const xhr = new XMLHttpRequest();
          xhr.open("POST", "/api/ingest");
          if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
          xhr.upload.onprogress = (e) => {
            if (!e.lengthComputable) return;
            const pct = Math.min(99, Math.round((e.loaded / e.total) * 100));
            setUploads((u) => u.map((it) => (it.id === id ? { ...it, pct } : it)));
          };
          xhr.upload.onload = () => {
            setUploads((u) => u.map((it) => (it.id === id ? { ...it, pct: 100, status: "processing" } : it)));
          };
          const finish = (status: "done" | "error", errMsg?: string) => {
            setUploads((u) => u.map((it) => (it.id === id ? { ...it, pct: 100, status, name: errMsg ? `${it.name} — ${errMsg}` : it.name } : it)));
            setTimeout(() => setUploads((u) => u.filter((it) => it.id !== id)), errMsg ? 6000 : 2500);
            resolve();
          };
          xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) return finish("done");
            let msg: string | undefined;
            if (xhr.status === 402) {
              try {
                const j = JSON.parse(xhr.responseText);
                if (j?.error === "plan_cap" && j?.reason === "documents_cap") {
                  msg = `Document limit reached (${j.count}/${j.limit}). Upgrade to add more.`;
                }
              } catch { /* ignore */ }
            }
            finish("error", msg ?? (xhr.status === 402 ? "Plan limit reached" : `Upload failed (${xhr.status})`));
          };
          xhr.onerror = () => finish("error", "Network error");
          xhr.send(fd);
        });
        qc.invalidateQueries({ queryKey: ["docs", workspaceId] }); qc.invalidateQueries({ queryKey: ["workspace-usage", workspaceId] });
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  const ingestUrl = async () => {
    const url = urlInput.trim();
    if (!url) return;
    setUrlError(null);
    setUrlBusy(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      const res = await fetch("/api/ingest-url", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ url, workspace_id: workspaceId }),
      });
      if (!res.ok) {
        let msg = "";
        try {
          const j = await res.clone().json();
          if (j?.error === "plan_cap") {
            msg = j.reason === "documents_cap"
              ? `Document limit reached (${j.count}/${j.limit}). Upgrade your plan to add more.`
              : `Monthly crawl-URL limit reached (${j.used}/${j.limit}). Resets ${j.resets_at ?? "next month"}.`;
          }
        } catch { /* fall back to text */ }
        if (!msg) msg = (await res.text()) || "Failed to ingest URL";
        setUrlError(msg);
      } else {
        setUrlInput("");
      }

      qc.invalidateQueries({ queryKey: ["docs", workspaceId] }); qc.invalidateQueries({ queryKey: ["workspace-usage", workspaceId] });
    } catch (e) {
      setUrlError(e instanceof Error ? e.message : String(e));
    } finally {
      setUrlBusy(false);
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      "application/pdf": [".pdf"],
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
      "text/csv": [".csv"],
      "text/plain": [".txt"],
      "text/markdown": [".md", ".markdown"],
    },
    multiple: true,
  });

  const crawlSite = async () => {
    const url = crawlUrl.trim();
    if (!url) return;
    setCrawlError(null);
    setCrawlResult(null);
    setCrawlBusy(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      const res = await fetch("/api/ingest-crawl", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ url, workspace_id: workspaceId, limit: crawlLimit }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok) {
        const jj = j as any;
        let msg: string;
        if (jj?.error === "plan_cap" && jj?.reason === "documents_cap") {
          msg = `Document limit reached (${jj.count}/${jj.limit}). Upgrade your plan to crawl more.`;
        } else if (jj?.error === "plan_cap" && jj?.reason === "crawl_monthly_cap") {
          msg = `Monthly crawl-URL limit reached (${jj.used}/${jj.limit}). Resets ${jj.resets_at ?? "next month"}.`;
        } else {
          msg = jj?.error || `Crawl failed (${res.status})`;
        }
        setCrawlError(msg);
      } else {
        setCrawlResult(`Crawled ${(j as any).pages_crawled} pages · ${(j as any).total_chunks} chunks indexed`);
        setCrawlUrl("");
      }

      qc.invalidateQueries({ queryKey: ["docs", workspaceId] }); qc.invalidateQueries({ queryKey: ["workspace-usage", workspaceId] });
    } catch (e) {
      setCrawlError(e instanceof Error ? e.message : String(e));
    } finally {
      setCrawlBusy(false);
    }
  };

  const docs = docsQ.data ?? [];

  return (
    <div className="mx-auto max-w-4xl p-3 sm:p-6 md:p-8">
      <PageHeader title="Knowledge Base" subtitle="Upload files, ingest a URL, or crawl a whole website — everything is chunked and vectorized into your private index." />





      {docs.length === 0 && uploads.length === 0 && (
        <div className="mt-6 rounded-2xl border border-[var(--violet)]/25 bg-gradient-to-br from-[color-mix(in_oklab,var(--violet)_10%,transparent)] to-[color-mix(in_oklab,var(--cyan)_6%,transparent)] p-5 glow-violet">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-[var(--violet)]">
            <Rocket className="h-3.5 w-3.5" /> Get your AI agent live in 3 steps
          </div>
          <ol className="mt-4 grid gap-3 sm:grid-cols-3">
            {[
              { n: 1, t: "Upload docs", d: "Drop PDFs, DOCX, CSVs — or paste a URL.", active: true },
              { n: 2, t: "Tune the AI", d: "Set persona, greeting & refusal policy.", active: false },
              { n: 3, t: "Embed widget", d: "Copy one <script> tag into your site.", active: false },
            ].map((s) => (
              <li
                key={s.n}
                className={cn(
                  "rounded-xl border p-3 transition-all",
                  s.active
                    ? "border-[var(--violet)]/50 bg-[color-mix(in_oklab,var(--violet)_10%,transparent)]"
                    : "border-foreground/10 bg-foreground/[0.02] opacity-70",
                )}
              >
                <div className="flex items-center gap-2">
                  <div
                    className={cn(
                      "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
                      s.active
                        ? "bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] text-[var(--primary-foreground)]"
                        : "border border-foreground/20 text-muted-foreground",
                    )}
                  >
                    {s.n}
                  </div>
                  <div className="text-sm font-semibold">{s.t}</div>
                </div>
                <div className="mt-1.5 text-[11px] text-muted-foreground">{s.d}</div>
              </li>
            ))}
          </ol>
        </div>
      )}


      <div {...getRootProps()} className={cn(
        "relative mt-6 cursor-pointer rounded-2xl border border-dashed border-foreground/15 p-6 text-center transition-all sm:p-10",
        "bg-foreground/[0.02] hover:border-[var(--violet)]/60 hover:bg-foreground/[0.04]",
        isDragActive && "border-[var(--violet)] bg-[color-mix(in_oklab,var(--violet)_10%,transparent)] glow-violet",
      )}>
        <input {...getInputProps()} />
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] text-[var(--primary-foreground)] sm:h-14 sm:w-14">
          {uploading > 0 ? <Loader2 className="h-5 w-5 animate-spin sm:h-6 sm:w-6" /> : <UploadIcon className="h-5 w-5 sm:h-6 sm:w-6" />}
        </div>
        <div className="mt-3 text-sm font-medium sm:mt-4 sm:text-base">
          {isDragActive ? "Drop to ingest" : "Drop files here or click to browse"}
        </div>
        <div className="mt-1 text-[11px] text-muted-foreground sm:text-xs">
          {uploading > 0 ? `Uploading ${uploading}…` : "PDF · DOCX · CSV · TXT · MD — extracted, embedded, indexed"}
      </div>

      {uploads.length > 0 && (
        <div className="mt-3 space-y-2">
          {uploads.map((u) => (
            <div key={u.id} className="rounded-xl border border-foreground/10 bg-foreground/[0.03] p-3">
              <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
                <span className="truncate font-medium">{u.name}</span>
                <span className="shrink-0 text-muted-foreground">
                  {u.status === "uploading" && `${u.pct}%`}
                  {u.status === "processing" && "Processing…"}
                  {u.status === "done" && "Uploaded"}
                  {u.status === "error" && <span className="text-destructive">Failed</span>}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-foreground/10">
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-200",
                    u.status === "error"
                      ? "bg-destructive"
                      : "bg-gradient-to-r from-[var(--violet)] to-[var(--cyan)]",
                    u.status === "processing" && "animate-pulse",
                  )}
                  style={{ width: `${u.pct}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
      </div>

      {/* URL ingestion */}
      <div className="mt-4 rounded-2xl border border-foreground/10 bg-foreground/[0.03] p-4">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
          <Sparkles className="h-3 w-3 text-[var(--cyan)]" /> Ingest from URL
        </div>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !urlBusy) ingestUrl(); }}
            placeholder="https://your-docs.com/page"
            className="flex-1 rounded-lg border border-foreground/10 bg-muted/50 px-3 py-2 text-sm outline-none focus:border-[var(--violet)]/60"
          />
          <button
            onClick={ingestUrl}
            disabled={urlBusy || !urlInput.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] px-4 py-2 text-sm font-medium text-[var(--primary-foreground)] disabled:opacity-50"
          >
            {urlBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            {urlBusy ? "Fetching…" : "Fetch & Index"}
          </button>
        </div>
        {urlError && <div className="mt-2 text-xs text-destructive">{urlError}</div>}
      </div>

      {/* Website crawler */}
      <div className="mt-4 rounded-2xl border border-foreground/10 bg-foreground/[0.03] p-4">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
          <Sparkles className="h-3 w-3 text-[var(--violet)]" /> Crawl whole website
        </div>
        <div className="mt-1 text-[11px] text-muted-foreground">
          Give a starting URL — we discover internal pages, scrape, chunk & index each one (up to 25).
        </div>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            value={crawlUrl}
            onChange={(e) => setCrawlUrl(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !crawlBusy) crawlSite(); }}
            placeholder="https://docs.your-product.com"
            className="flex-1 rounded-lg border border-foreground/10 bg-muted/50 px-3 py-2 text-sm outline-none focus:border-[var(--violet)]/60"
          />
          <input
            type="number"
            min={1}
            max={25}
            value={crawlLimit}
            onChange={(e) => setCrawlLimit(Math.min(25, Math.max(1, Number(e.target.value) || 1)))}
            className="w-20 rounded-lg border border-foreground/10 bg-muted/50 px-3 py-2 text-sm outline-none focus:border-[var(--violet)]/60"
            title="Max pages"
          />
          <button
            onClick={crawlSite}
            disabled={crawlBusy || !crawlUrl.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] px-4 py-2 text-sm font-medium text-[var(--primary-foreground)] disabled:opacity-50"
          >
            {crawlBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            {crawlBusy ? "Crawling…" : "Crawl & Index"}
          </button>
        </div>
        {crawlError && <div className="mt-2 text-xs text-destructive">{crawlError}</div>}
        {crawlResult && <div className="mt-2 text-xs text-emerald-600 dark:text-emerald-400">{crawlResult}</div>}
      </div>




      <div className="mt-8">
        {(() => {
          const selectedIds = docs.filter((d: any) => selected[d.id]).map((d: any) => d.id);
          const allSelected = docs.length > 0 && selectedIds.length === docs.length;
          const optimisticDelete = (ids: string[]) => {
            // Instant UI update — remove from cache before the server round-trip.
            qc.setQueryData(["docs", workspaceId], (prev: any) =>
              Array.isArray(prev) ? prev.filter((x: any) => !ids.includes(x.id)) : prev,
            );
            setSelected((s) => {
              const next = { ...s };
              ids.forEach((id) => delete next[id]);
              return next;
            });
          };
          const deleteOne = (id: string) => {
            optimisticDelete([id]);
            // Fire-and-forget; if server rejects, background refetch will restore the row.
            del({ data: { workspaceId, documentId: id } }).catch(() => {
              qc.invalidateQueries({ queryKey: ["docs", workspaceId] }); qc.invalidateQueries({ queryKey: ["workspace-usage", workspaceId] });
            });
          };
          const deleteSelected = async () => {
            if (selectedIds.length === 0) return;
            if (!confirm(`Delete ${selectedIds.length} document${selectedIds.length === 1 ? "" : "s"}? This cannot be undone.`)) return;
            setBulkBusy(true);
            const ids = [...selectedIds];
            optimisticDelete(ids);
            try {
              // Parallel deletes — each server fn is small and workspace-scoped.
              await Promise.allSettled(ids.map((id) => del({ data: { workspaceId, documentId: id } })));
            } finally {
              setBulkBusy(false);
              qc.invalidateQueries({ queryKey: ["docs", workspaceId] }); qc.invalidateQueries({ queryKey: ["workspace-usage", workspaceId] });
            }
          };
          return (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                  Indexed documents ({docs.length})
                </h3>
                {docs.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelected(allSelected ? {} : Object.fromEntries(docs.map((d: any) => [d.id, true])));
                      }}
                      className="rounded-lg border border-foreground/15 bg-foreground/5 px-3 py-1.5 text-xs hover:bg-foreground/10"
                    >
                      {allSelected ? "Clear selection" : "Select all"}
                    </button>
                    <button
                      type="button"
                      onClick={deleteSelected}
                      disabled={selectedIds.length === 0 || bulkBusy}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all",
                        selectedIds.length === 0 || bulkBusy
                          ? "cursor-not-allowed bg-foreground/5 text-muted-foreground"
                          : "bg-destructive/90 text-destructive-foreground hover:bg-destructive",
                      )}
                    >
                      {bulkBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                      Delete {selectedIds.length > 0 ? `(${selectedIds.length})` : "selected"}
                    </button>
                  </div>
                )}
              </div>
              <ul className="mt-3 space-y-2">
                {docs.map((d: any) => {
                  const busy = d.status === "extracting" || d.status === "vectorizing" || d.status === "uploading";
                  const isSel = !!selected[d.id];
                  return (
                    <li
                      key={d.id}
                      className={cn(
                        "group relative overflow-hidden rounded-xl border p-4 transition-colors",
                        isSel
                          ? "border-[var(--violet)]/60 bg-[color-mix(in_oklab,var(--violet)_8%,transparent)]"
                          : "border-foreground/10 bg-foreground/[0.03]",
                      )}
                    >
                      {busy && <div className="absolute inset-x-0 bottom-0 h-[2px] shimmer" />}
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          onClick={() => setSelected((s) => ({ ...s, [d.id]: !s[d.id] }))}
                          role="checkbox"
                          aria-checked={isSel}
                          className={cn(
                            "mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-all",
                            isSel
                              ? "border-[var(--violet)] bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] text-[var(--primary-foreground)]"
                              : "border-foreground/25 hover:border-foreground/60",
                          )}
                        >
                          {isSel && <Check className="h-3 w-3" />}
                        </button>
                        <div className="rounded-lg bg-foreground/5 p-2"><FileText className="h-4 w-4 text-[var(--cyan)]" /></div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium">{d.file_name}</div>
                          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                            {d.status === "ready" && (<><CheckCircle2 className="h-3 w-3 text-emerald-600 dark:text-emerald-400" /><span>{d.page_count ?? "?"} pages · {d.chunk_count ?? "?"} chunks</span></>)}
                            {busy && (<><Loader2 className="h-3 w-3 animate-spin text-[var(--violet)]" /><span className="text-gradient font-medium capitalize">{d.status}…</span></>)}
                            {d.status === "error" && (<><AlertCircle className="h-3 w-3 text-destructive" /><span className="truncate text-destructive">{d.error ?? "Failed"}</span></>)}
                          </div>
                        </div>
                        <button
                          onClick={() => deleteOne(d.id)}
                          aria-label="Delete document"
                          className="opacity-60 transition-all hover:text-destructive hover:opacity-100 group-hover:opacity-100"
                        ><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </li>
                  );
                })}
                {docs.length === 0 && (
                  <li className="rounded-2xl border border-dashed border-foreground/10 bg-foreground/[0.02] py-12 text-center">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--violet)]/20 to-[var(--cyan)]/20 border border-foreground/10">
                      <FileText className="h-5 w-5 text-[var(--violet)]" />
                    </div>
                    <div className="text-sm font-medium">Your knowledge base is empty</div>
                    <div className="mt-1 text-xs text-muted-foreground">Drop a PDF above — we'll chunk, embed and index it in seconds.</div>
                  </li>
                )}
              </ul>
            </>
          );
        })()}
      </div>
    </div>
  );
}

/* -------------------- CHAT PANE -------------------- */

/* -------------------- SKELETON LOADERS -------------------- */

function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-lg bg-[color-mix(in_oklab,var(--foreground)_6%,transparent)]",
        "before:absolute before:inset-0 before:-translate-x-full before:animate-[shimmer_1.6s_infinite]",
        "before:bg-gradient-to-r before:from-transparent before:via-[color-mix(in_oklab,var(--violet)_18%,transparent)] before:to-transparent",
        className,
      )}
    />
  );
}

type SkeletonVariant = "list" | "cards" | "form" | "stats" | "chat";

function PaneSkeleton({
  title,
  subtitle,
  variant = "list",
}: {
  title: string;
  subtitle: string;
  variant?: SkeletonVariant;
}) {
  return (
    <div className="mx-auto max-w-6xl p-3 sm:p-6 md:p-8 fade-up">
      <PageHeader title={title} subtitle={subtitle} />

      {variant === "stats" && (
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="glass rounded-2xl p-5">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="mt-3 h-8 w-16" />
            </div>
          ))}
        </div>
      )}

      {variant === "cards" && (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="glass rounded-2xl p-5">
              <div className="flex items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
              <div className="mt-4 space-y-2">
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-5/6" />
              </div>
            </div>
          ))}
        </div>
      )}

      {variant === "form" && (
        <div className="mt-6 glass rounded-2xl p-6 space-y-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3 w-32" />
              <Skeleton className="h-10 w-full" />
            </div>
          ))}
        </div>
      )}

      {variant === "chat" && (
        <div className="mt-6 space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className={cn("flex gap-3", i % 2 === 1 && "flex-row-reverse")}>
              <Skeleton className="h-8 w-8 rounded-lg" />
              <Skeleton className={cn("h-16 rounded-2xl", i % 2 === 1 ? "w-2/5" : "w-3/5")} />
            </div>
          ))}
        </div>
      )}

      {variant === "list" && (
        <div className="mt-6 glass rounded-2xl p-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center gap-3 border-b border-foreground/5 p-4 last:border-0">
              <Skeleton className="h-9 w-9 rounded-lg" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3 w-2/5" />
                <Skeleton className="h-3 w-1/4" />
              </div>
              <Skeleton className="h-6 w-20 rounded-full" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* -------------------- TUNING -------------------- */

function TuningPane({ workspaceId, canEdit }: { workspaceId: string; canEdit: boolean }) {
  const get = useServerFn(getWidgetSettings);
  const update = useServerFn(updateWidgetSettings);
  const qc = useQueryClient();
  const settingsQ = useQuery({ queryKey: ["settings", workspaceId], queryFn: () => get({ data: { workspaceId } }) });
  const [prompt, setPrompt] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => { if (settingsQ.data) setPrompt(settingsQ.data.ai_system_prompt); }, [settingsQ.data]);

  if (settingsQ.isLoading) return <PaneSkeleton title="AI Tuning" subtitle="Shape the persona and behavior of your agent." variant="form" />;

  const save = async () => {
    await update({ data: { workspaceId, ai_system_prompt: prompt } });
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
    qc.invalidateQueries({ queryKey: ["settings", workspaceId] });
  };

  return (
    <div className="mx-auto max-w-3xl p-4 sm:p-6 md:p-8">
      <PageHeader title="AI Tuning" subtitle="Shape the persona and behavior of your agent." />
      <div className="glass mt-6 rounded-2xl p-6">
        <label className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">System Prompt</label>
        <textarea
          value={prompt}
          disabled={!canEdit}
          onChange={(e) => setPrompt(e.target.value)}
          rows={12}
          className="mt-2 w-full rounded-xl border border-foreground/10 bg-foreground/5 p-4 text-sm outline-none focus:border-[var(--violet)] disabled:opacity-60"
        />
        <div className="mt-4 flex items-center justify-between">
          <p className="text-xs text-muted-foreground">Tip: instruct the agent to only answer from the docs and cite sources.</p>
          {canEdit && (
            <button onClick={save} className="flex items-center gap-2 rounded-xl bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] px-4 py-2 text-sm font-semibold text-[var(--primary-foreground)] hover:glow-violet">
              {saved ? <><Check className="h-4 w-4" /> Saved</> : "Save prompt"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* -------------------- APPEARANCE -------------------- */

function AppearancePane({ workspaceId, canEdit }: { workspaceId: string; canEdit: boolean }) {
  const get = useServerFn(getWidgetSettings);
  const update = useServerFn(updateWidgetSettings);
  const qc = useQueryClient();
  const s = useQuery({ queryKey: ["settings", workspaceId], queryFn: () => get({ data: { workspaceId } }) });
  const [botName, setBotName] = useState("");
  const [greeting, setGreeting] = useState("");
  const [color, setColor] = useState("#8B5CF6");
  const [hideBranding, setHideBranding] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (s.data) {
      setBotName(s.data.bot_name);
      setGreeting(s.data.greeting_message);
      setColor(s.data.primary_color);
      setHideBranding(!!(s.data as any).hide_branding);
    }
  }, [s.data]);

  if (s.isLoading) return <PaneSkeleton title="Appearance" subtitle="Customize how your widget looks on visitors' sites." variant="form" />;

  const save = async () => {
    await update({ data: { workspaceId, bot_name: botName, greeting_message: greeting, primary_color: color, hide_branding: hideBranding } });
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
    qc.invalidateQueries({ queryKey: ["settings", workspaceId] });
  };

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-6 md:p-8">
      <PageHeader title="Widget Appearance" subtitle="Customize how your embedded chat looks to visitors." />
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <div className="glass space-y-4 rounded-2xl p-6">
          <Field label="Bot name">
            <input disabled={!canEdit} value={botName} onChange={(e) => setBotName(e.target.value)} className="input" />
          </Field>
          <Field label="Greeting message">
            <textarea disabled={!canEdit} value={greeting} onChange={(e) => setGreeting(e.target.value)} rows={3} className="input" />
          </Field>
          <Field label="Primary color">
            <div className="flex items-center gap-3">
              <input disabled={!canEdit} type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 w-14 cursor-pointer rounded-lg border border-foreground/10 bg-transparent" />
              <input disabled={!canEdit} value={color} onChange={(e) => setColor(e.target.value)} className="input" />
            </div>
          </Field>
          <div className="flex items-center justify-between rounded-xl border border-foreground/10 bg-foreground/[0.02] p-3">
            <div>
              <div className="text-sm font-medium">White-label mode</div>
              <div className="text-xs text-muted-foreground">Hide the "Powered by DocuMind" footer inside the widget.</div>
            </div>
            <label className="inline-flex cursor-pointer items-center">
              <input type="checkbox" disabled={!canEdit} checked={hideBranding} onChange={(e) => setHideBranding(e.target.checked)} className="peer sr-only" />
              <span className="relative h-6 w-11 rounded-full bg-foreground/10 transition-colors peer-checked:bg-[var(--violet)]">
                <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform peer-checked:translate-x-5" />
              </span>
            </label>
          </div>
          {canEdit && (
            <button onClick={save} className="flex items-center gap-2 rounded-xl bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] px-4 py-2 text-sm font-semibold text-[var(--primary-foreground)] hover:glow-violet">
              {saved ? <><Check className="h-4 w-4" /> Saved</> : "Save appearance"}
            </button>
          )}
        </div>

        {/* Preview */}
        <div className="glass rounded-2xl p-6">
          <div className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">Preview</div>
          <div className="mt-3 rounded-2xl border border-foreground/10 bg-muted/60 p-4">
            <div className="mb-3 flex items-center gap-2">
              <div style={{ background: color }} className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--primary-foreground)]"><Sparkles className="h-4 w-4" /></div>
              <div className="text-sm font-semibold">{botName || "Bot"}</div>
            </div>
            <div className="glass max-w-[85%] rounded-2xl px-4 py-3 text-sm">{greeting || "Hi!"}</div>
            <div className="mt-2 flex justify-end">
              <div style={{ background: color, color: "#000" }} className="max-w-[85%] rounded-2xl px-4 py-3 text-sm font-medium">Example question</div>
            </div>
          </div>
        </div>
      </div>
      <style>{`.input{width:100%;border-radius:0.75rem;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.05);padding:0.6rem 0.9rem;font-size:0.875rem;outline:none;color:inherit}.input:focus{border-color:var(--violet)}.input:disabled{opacity:0.6}`}</style>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">{label}</div>
      {children}
    </label>
  );
}

/* -------------------- EMBED -------------------- */

function EmbedPane({ workspace, canEdit }: { workspace: any; canEdit: boolean }) {
  const rotate = useServerFn(rotateWidgetKey);
  const qc = useQueryClient();
  const [copied, setCopied] = useState(false);
  const [rotating, setRotating] = useState(false);
  const PUBLISHED_ORIGIN = "https://documind.agenticcore.tech";
  const [origin, setOrigin] = useState(PUBLISHED_ORIGIN);
  const [isPreview, setIsPreview] = useState(false);
  useEffect(() => {
    const o = window.location.origin;
    const preview = /id-preview--/.test(o) || /\.lovableproject\.com$/.test(o) || /localhost/.test(o);
    setIsPreview(preview);
    setOrigin(preview ? PUBLISHED_ORIGIN : o);
  }, []);
  const snippet = `<script src="${origin}/widget.js?key=${workspace.widget_key}" async></script>`;

  const copy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(snippet);
      } else {
        const ta = document.createElement("textarea");
        ta.value = snippet;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (e) {
      alert("Copy failed. Please select the snippet manually.");
    }
  };
  const doRotate = async () => {
    if (!confirm("Rotate widget key? Old embed snippets will stop working.")) return;
    setRotating(true);
    await rotate({ data: { workspaceId: workspace.id } });
    qc.invalidateQueries({ queryKey: ["workspaces"] });
    setRotating(false);
  };

  return (
    <div className="mx-auto max-w-3xl p-4 sm:p-6 md:p-8">
      <PageHeader title="Embed Code" subtitle="Drop this snippet before </body> on any site." />
      <div className="glass mt-6 rounded-2xl p-6">
        {isPreview && (
          <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
            ⚠️ You're viewing the preview URL, which requires login and won't work on external sites.
            <strong> Publish your app</strong>, then set the origin below to your published domain (e.g. <code>https://documind.agenticcore.tech</code> or your custom domain).
          </div>
        )}
        <div className="mb-3">
          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">Site origin</div>
          <input
            value={origin}
            onChange={(e) => setOrigin(e.target.value.replace(/\/$/, ""))}
            placeholder="https://your-site.com"
            className="w-full rounded-xl border border-foreground/10 bg-muted/60 px-3 py-2 text-sm font-mono outline-none focus:border-[var(--violet)]"
          />
        </div>
        <pre className="overflow-x-auto rounded-xl border border-foreground/10 bg-muted/70 p-3 text-[11px] text-[var(--cyan)] sm:p-4 sm:text-xs">
          <code className="break-all whitespace-pre-wrap">{snippet}</code>
        </pre>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button onClick={copy} className="flex items-center gap-2 rounded-xl bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] px-4 py-2 text-sm font-semibold text-[var(--primary-foreground)] hover:glow-violet">
            {copied ? <><Check className="h-4 w-4" /> Copied</> : <><Copy className="h-4 w-4" /> Copy snippet</>}
          </button>
          {canEdit && (
            <button onClick={doRotate} disabled={rotating} className="flex items-center gap-2 rounded-xl border border-foreground/10 px-4 py-2 text-sm hover:bg-foreground/5">
              {rotating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              Rotate key
            </button>
          )}
          <a href={`/widget/${workspace.widget_key}`} target="_blank" rel="noreferrer" className="text-sm text-muted-foreground hover:text-foreground">Preview widget →</a>
        </div>
        <div className="mt-3 text-xs text-muted-foreground">
          Widget key: <span className="font-mono">{workspace.widget_key}</span>
        </div>
      </div>

      <DomainLockSection workspaceId={workspace.id} canEdit={canEdit} />
      {canEdit && <WidgetSigningSecretSection workspaceId={workspace.id} />}
    </div>
  );
}

function WidgetSigningSecretSection({ workspaceId }: { workspaceId: string }) {
  const getSecret = useServerFn(getWidgetSigningSecret);
  const rotateSecret = useServerFn(rotateWidgetSigningSecret);
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["widget-signing-secret", workspaceId],
    queryFn: () => getSecret({ data: { workspaceId } }),
  });
  const [reveal, setReveal] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [copied, setCopied] = useState(false);
  const secret = q.data?.signing_secret ?? "";
  const masked = secret ? `${secret.slice(0, 6)}${"•".repeat(20)}${secret.slice(-4)}` : "—";

  const doRotate = async () => {
    if (!confirm("Rotate signing secret? Any tokens minted with the old secret will stop verifying immediately.")) return;
    setRotating(true);
    try {
      await rotateSecret({ data: { workspaceId } });
      await qc.invalidateQueries({ queryKey: ["widget-signing-secret", workspaceId] });
      setReveal(true);
    } finally { setRotating(false); }
  };
  const doCopy = async () => {
    if (!secret) return;
    try { await navigator.clipboard.writeText(secret); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* noop */ }
  };

  return (
    <div className="glass mt-6 rounded-2xl p-6">
      <div className="mb-1 text-sm font-semibold">Widget signing secret</div>
      <div className="mb-4 text-xs text-muted-foreground">
        Use this secret on your server to sign an HMAC token that identifies the logged-in end-user to the widget. Never expose it in the browser.
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 basis-full break-all rounded-xl border border-foreground/10 bg-muted/70 px-3 py-2 font-mono text-xs sm:basis-auto sm:min-w-[240px]">
          {reveal ? (secret || "—") : masked}
        </code>
        <button onClick={() => setReveal((v) => !v)} className="rounded-xl border border-foreground/10 px-3 py-2 text-xs hover:bg-foreground/5">
          {reveal ? "Hide" : "Reveal"}
        </button>
        <button onClick={doCopy} disabled={!secret} className="flex items-center gap-2 rounded-xl border border-foreground/10 px-3 py-2 text-xs hover:bg-foreground/5 disabled:opacity-50">
          {copied ? <><Check className="h-3.5 w-3.5" /> Copied</> : <><Copy className="h-3.5 w-3.5" /> Copy</>}
        </button>
        <button onClick={doRotate} disabled={rotating} className="flex items-center gap-2 rounded-xl border border-foreground/10 px-3 py-2 text-xs hover:bg-foreground/5">
          {rotating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          Rotate
        </button>
      </div>
      <details className="mt-4 rounded-xl border border-foreground/10 bg-muted/40 p-3 text-xs">
        <summary className="cursor-pointer font-semibold">How to mint a user token (server-side)</summary>
        <pre className="mt-2 overflow-x-auto text-[11px] text-muted-foreground"><code>{`// Node.js example
import crypto from "crypto";
const payload = JSON.stringify({
  sub: user.id,
  email: user.email,
  name: user.name,
  exp: Math.floor(Date.now() / 1000) + 60 * 15, // 15 min
});
const b64url = (b) => Buffer.from(b).toString("base64")
  .replace(/=+$/, "").replace(/\\+/g, "-").replace(/\\//g, "_");
const payloadB64 = b64url(payload);
const sig = crypto.createHmac("sha256", SIGNING_SECRET)
  .update(payloadB64).digest("base64")
  .replace(/=+$/, "").replace(/\\+/g, "-").replace(/\\//g, "_");
const userToken = payloadB64 + "." + sig;
// Pass userToken to the widget on your page — never expose SIGNING_SECRET.`}</code></pre>
      </details>
    </div>
  );
}


function DomainLockSection({ workspaceId, canEdit }: { workspaceId: string; canEdit: boolean }) {
  const getS = useServerFn(getWidgetSettings);
  const update = useServerFn(updateWidgetSettings);
  const qc = useQueryClient();
  const s = useQuery({ queryKey: ["settings", workspaceId], queryFn: () => getS({ data: { workspaceId } }) });
  const [origins, setOrigins] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (s.data) setOrigins(((s.data as any).allowed_origins ?? []).join("\n"));
  }, [s.data]);

  const save = async () => {
    const list = origins.split("\n").map(l => l.trim()).filter(Boolean);
    await update({ data: { workspaceId, allowed_origins: list } });
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
    qc.invalidateQueries({ queryKey: ["settings", workspaceId] });
  };

  return (
    <div className="glass mt-6 rounded-2xl p-6">
      <div className="flex items-center gap-3">
        <Shield className="h-5 w-5 text-[var(--violet)]" />
        <div>
          <div className="text-sm font-semibold">Domain lock</div>
          <div className="text-xs text-muted-foreground">Only listed hostnames can call your widget. Leave empty to allow all. Rate limiting is always on (20 req/min per IP, 500/hr per widget).</div>
        </div>
      </div>
      <textarea
        disabled={!canEdit}
        value={origins}
        onChange={(e) => setOrigins(e.target.value)}
        placeholder={"example.com\napp.example.com\n*.example.com"}
        rows={5}
        className="mt-3 w-full rounded-xl border border-foreground/10 bg-muted/60 p-3 font-mono text-xs outline-none focus:border-[var(--violet)]"
      />
      {canEdit && (
        <button onClick={save} className="mt-3 rounded-xl bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] px-4 py-2 text-sm font-semibold text-[var(--primary-foreground)] hover:glow-violet">
          {saved ? <><Check className="mr-1 inline h-4 w-4" /> Saved</> : "Save allowed domains"}
        </button>
      )}
    </div>
  );
}


/* -------------------- LOGS -------------------- */

function LogsPane({ workspaceId }: { workspaceId: string }) {
  const list = useServerFn(listChatLogs);
  const q = useQuery({ queryKey: ["logs", workspaceId], queryFn: () => list({ data: { workspaceId, limit: 100 } }) });
  const logs = (q.data ?? []) as any[];

  if (q.isLoading) return <PaneSkeleton title="Chat Logs" subtitle="Every conversation your visitors have had with the widget." variant="list" />;

  const exportCsv = () => {
    const headers = ["created_at", "session_id", "visitor_message", "ai_response", "confidence", "sentiment", "was_unanswered", "escalated"];
    const csv = [
      headers.join(","),
      ...logs.map((l) => headers.map((h) => csvCell((l as any)[h])).join(",")),
    ].join("\n");

    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `chat-logs-${workspaceId.slice(0, 8)}-${Date.now()}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-5xl p-3 sm:p-6 md:p-8">
      <div className="flex items-center justify-between">
        <PageHeader title="Chat Logs" subtitle="Every conversation your visitors have had with the widget." />
        {logs.length > 0 && (
          <button onClick={exportCsv} className="flex items-center gap-2 rounded-lg border border-foreground/10 px-3 py-1.5 text-xs hover:bg-foreground/5">
            <Download className="h-3 w-3" /> Export CSV
          </button>
        )}
      </div>
      <div className="glass mt-6 overflow-hidden rounded-2xl">
        {logs.length === 0 ? (
          <div className="py-16 text-center text-sm text-muted-foreground">No visitor chats yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-foreground/[0.03] text-[11px] uppercase tracking-widest text-muted-foreground">
                <tr>
                  <th className="sticky left-0 z-10 bg-background/95 px-4 py-3 backdrop-blur">When</th>
                  <th className="px-4 py-3">Visitor</th>
                  <th className="px-4 py-3">Response</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-foreground/5">
                {logs.map((l: any) => (
                  <tr key={l.id} className="hover:bg-foreground/[0.03]">
                    <td className="sticky left-0 z-10 whitespace-nowrap bg-background/95 px-4 py-3 text-xs text-muted-foreground backdrop-blur">{new Date(l.created_at).toLocaleString()}</td>
                    <td className="max-w-xs px-4 py-3">{l.visitor_message}</td>
                    <td className="max-w-md px-4 py-3 text-muted-foreground">{l.ai_response.slice(0, 200)}{l.ai_response.length > 200 && "…"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------- TEAM -------------------- */

function TeamPane({ workspaceId, canManage }: { workspaceId: string; canManage: boolean }) {
  const qc = useQueryClient();
  const listM = useServerFn(listMembers);
  const listI = useServerFn(listInvites);
  const invite = useServerFn(inviteMember);
  const revoke = useServerFn(revokeInvite);
  const remove = useServerFn(removeMember);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "member">("member");
  const [busy, setBusy] = useState(false);
  const [inviteLink, setInviteLink] = useState<string | null>(null);

  const membersQ = useQuery({ queryKey: ["members", workspaceId], queryFn: () => listM({ data: { workspaceId } }) });
  const invitesQ = useQuery({ queryKey: ["invites", workspaceId], queryFn: () => listI({ data: { workspaceId } }), enabled: canManage });

  if (membersQ.isLoading) return <PaneSkeleton title="Team" subtitle="Invite teammates and manage roles." variant="list" />;

  const submitInvite = async () => {
    if (!email) return;
    setBusy(true);
    try {
      const inv = await invite({ data: { workspaceId, email, role } });
      const link = `${window.location.origin}/invite/${inv.token}`;
      setInviteLink(link);
      setEmail("");
      qc.invalidateQueries({ queryKey: ["invites", workspaceId] });
    } finally { setBusy(false); }
  };

  return (
    <div className="mx-auto w-full max-w-4xl p-3 sm:p-6 md:p-8">
      <PageHeader title="Team" subtitle="Members can read; admins and owners can manage the workspace." />

      {canManage && (
        <div className="glass mt-4 rounded-2xl p-4 sm:mt-6 sm:p-6">
          <div className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">Invite new member</div>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <input type="email" placeholder="email@company.com" value={email} onChange={(e) => setEmail(e.target.value)} className="input w-full min-w-0 sm:w-auto sm:flex-1" />
            <div className="flex w-full gap-2 sm:w-auto sm:flex-none">
              <select value={role} onChange={(e) => setRole(e.target.value as any)} className="input min-w-0 flex-1 sm:w-32 sm:flex-none">
                <option value="member">Member</option>
                <option value="admin">Admin</option>
              </select>
              <button onClick={submitInvite} disabled={busy || !email} className="shrink-0 whitespace-nowrap rounded-xl bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] px-4 py-2 text-sm font-semibold text-[var(--primary-foreground)] hover:glow-violet disabled:opacity-50">
                {busy ? "Sending…" : "Create invite"}
              </button>
            </div>
          </div>
          {inviteLink && (
            <div className="mt-3 rounded-xl border border-[var(--cyan)]/30 bg-[var(--cyan)]/10 p-3 text-xs">
              <div className="font-semibold">Invite link (send this to the invitee):</div>
              <div className="mt-1 flex min-w-0 items-center gap-2">
                <code className="min-w-0 flex-1 truncate">{inviteLink}</code>
                <button onClick={() => navigator.clipboard.writeText(inviteLink)} className="shrink-0 rounded-md bg-foreground/10 px-2 py-1"><Copy className="h-3 w-3" /></button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="glass mt-4 overflow-hidden rounded-2xl sm:mt-6">
        <div className="border-b border-foreground/10 px-4 py-3 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">Members</div>
        <ul className="divide-y divide-foreground/5">
          {(membersQ.data ?? []).map((m: any) => (
            <li key={m.id} className="flex items-center justify-between gap-3 px-3 py-3 text-sm sm:px-4">
              <div className="min-w-0 flex-1">
                <div className="truncate">{m.email ?? m.user_id.slice(0, 8) + "…"}</div>
                <div className="truncate text-xs text-muted-foreground capitalize">{m.role}</div>
              </div>
              {canManage && m.role !== "owner" && (
                <button onClick={async () => { await remove({ data: { workspaceId, memberId: m.id } }); membersQ.refetch(); }} className="shrink-0 text-xs text-muted-foreground hover:text-destructive"><X className="h-4 w-4" /></button>
              )}
            </li>
          ))}
        </ul>
      </div>

      {canManage && (invitesQ.data ?? []).length > 0 && (
        <div className="glass mt-4 overflow-hidden rounded-2xl sm:mt-6">
          <div className="border-b border-foreground/10 px-4 py-3 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">Pending invites</div>
          <ul className="divide-y divide-foreground/5">
            {(invitesQ.data ?? []).map((inv: any) => {
              const link = `${window.location.origin}/invite/${inv.token}`;
              return (
                <li key={inv.id} className="flex items-center justify-between gap-3 px-3 py-3 text-sm sm:px-4">
                  <div className="min-w-0 flex-1">
                    <div className="truncate">{inv.email}</div>
                    <div className="truncate text-xs text-muted-foreground capitalize">{inv.role} · expires {new Date(inv.expires_at).toLocaleDateString()}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button onClick={() => navigator.clipboard.writeText(link)} className="rounded-md bg-foreground/10 px-2 py-1 text-xs"><Copy className="h-3 w-3" /></button>
                    <button onClick={async () => { await revoke({ data: { workspaceId, inviteId: inv.id } }); invitesQ.refetch(); }} className="text-muted-foreground hover:text-destructive"><X className="h-4 w-4" /></button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <style>{`.input{width:100%;border-radius:0.75rem;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.05);padding:0.6rem 0.9rem;font-size:0.875rem;outline:none;color:inherit;min-width:0}.input:focus{border-color:var(--violet)}`}</style>
    </div>
  );
}

/* -------------------- SETTINGS -------------------- */

function SettingsPane({ workspace, canEdit, onChange }: { workspace: any; canEdit: boolean; onChange: () => void }) {
  const rename = useServerFn(renameWorkspace);
  const [name, setName] = useState(workspace.company_name);
  const [saved, setSaved] = useState(false);

  const save = async () => {
    await rename({ data: { workspaceId: workspace.id, company_name: name } });
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
    onChange();
  };

  return (
    <div className="mx-auto max-w-2xl p-4 sm:p-6 md:p-8">
      <PageHeader title="Settings" subtitle="Workspace-level configuration." />
      <div className="glass mt-6 rounded-2xl p-6">
        <Field label="Workspace name">
          <input disabled={!canEdit} value={name} onChange={(e) => setName(e.target.value)} className="input" />
        </Field>
        {canEdit && (
          <button onClick={save} className="mt-4 rounded-xl bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] px-4 py-2 text-sm font-semibold text-[var(--primary-foreground)] hover:glow-violet">
            {saved ? "Saved" : "Save"}
          </button>
        )}
      </div>
      <Link
        to="/two-factor"
        className="glass mt-4 flex items-center justify-between rounded-2xl p-6 transition-colors hover:bg-foreground/5"
      >
        <div className="flex items-center gap-3">
          <Shield className="h-5 w-5 text-[var(--cyan)]" />
          <div>
            <div className="text-sm font-semibold">Two-Factor Authentication</div>
            <div className="text-xs text-muted-foreground">Add an extra layer of security to your account.</div>
          </div>
        </div>
        <ExternalLink className="h-4 w-4 text-muted-foreground" />
      </Link>
      <style>{`.input{width:100%;border-radius:0.75rem;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.05);padding:0.6rem 0.9rem;font-size:0.875rem;outline:none;color:inherit}.input:focus{border-color:var(--violet)}`}</style>
    </div>
  );
}

/* -------------------- LEADS -------------------- */

function LeadsPane({ workspaceId, canManage }: { workspaceId: string; canManage: boolean }) {
  const list = useServerFn(listLeads);
  const del = useServerFn(deleteLead);
  const getS = useServerFn(getWidgetSettings);
  const update = useServerFn(updateWidgetSettings);
  const qc = useQueryClient();
  const [enabled, setEnabled] = useState(false);
  const [webhook, setWebhook] = useState("");
  const [secret, setSecret] = useState("");
  const [saved, setSaved] = useState(false);

  const leadsQ = useQuery({ queryKey: ["leads", workspaceId], queryFn: () => list({ data: { workspaceId, limit: 200 } }) });
  const settingsQ = useQuery({ queryKey: ["settings", workspaceId], queryFn: () => getS({ data: { workspaceId } }) });

  useEffect(() => {
    if (settingsQ.data && !settingsQ.isLoading) {
      setEnabled(!!(settingsQ.data as any).lead_capture_enabled);
      setWebhook((settingsQ.data as any).lead_webhook_url ?? "");
      setSecret((settingsQ.data as any).lead_webhook_secret ?? "");
    }
  }, [settingsQ.data, settingsQ.isLoading]);

  if (leadsQ.isLoading || settingsQ.isLoading) return <PaneSkeleton title="Leads" subtitle="Captured leads from your widget conversations." variant="list" />;

  const saveConfig = async () => {
    await update({ data: {
      workspaceId,
      lead_capture_enabled: enabled,
      lead_webhook_url: webhook.trim() || null,
      lead_webhook_secret: secret.trim() || null,
    }});
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
    qc.invalidateQueries({ queryKey: ["settings", workspaceId] });
  };

  const exportCsv = () => {
    const rows = (leadsQ.data ?? []) as any[];
    const headers = ["created_at","name","email","company","company_size","intent","score"];
    const csv = [headers.join(","), ...rows.map(r => headers.map(h => csvCell(r[h])).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `leads-${workspaceId.slice(0,8)}-${Date.now()}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const leads = (leadsQ.data ?? []) as any[];

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6 md:p-8">
      <PageHeader title="Leads" subtitle="Stealth-captured visitor details from every widget conversation." />

      {canManage && (
        <div className="glass mt-6 rounded-2xl p-6">
          <div className="flex items-center gap-3">
            <Webhook className="h-5 w-5 text-[var(--cyan)]" />
            <div className="flex-1">
              <div className="text-sm font-semibold">Lead capture engine</div>
              <div className="text-xs text-muted-foreground">Extract name, email, company, and intent silently during chat. Fire a webhook when qualified.</div>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="peer sr-only" />
              <span className="h-6 w-11 rounded-full bg-foreground/10 transition-colors peer-checked:bg-[var(--violet)] relative">
                <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform peer-checked:translate-x-5" />
              </span>
            </label>
          </div>

          {enabled && (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <Field label="Webhook URL (POST)">
                <input value={webhook} onChange={(e) => setWebhook(e.target.value)} placeholder="https://your-crm.com/hooks/lead" className="input" />
              </Field>
              <Field label="HMAC secret (optional)">
                <input value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="For X-DocuMind-Signature" className="input" />
              </Field>
            </div>
          )}
          <div className="mt-4">
            <button onClick={saveConfig} className="rounded-xl bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] px-4 py-2 text-sm font-semibold text-[var(--primary-foreground)] hover:glow-violet">
              {saved ? <><Check className="mr-1 inline h-4 w-4" /> Saved</> : "Save configuration"}
            </button>
          </div>
        </div>
      )}

      <div className="mt-6 flex items-center justify-between">
        <div className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
          Captured leads ({leads.length})
        </div>
        {leads.length > 0 && (
          <button onClick={exportCsv} className="flex items-center gap-2 rounded-lg border border-foreground/10 px-3 py-1.5 text-xs hover:bg-foreground/5">
            <Download className="h-3 w-3" /> Export CSV
          </button>
        )}
      </div>

      <div className="glass mt-3 overflow-hidden rounded-2xl">
        {leads.length === 0 ? (
          <div className="py-16 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--violet)]/20 to-[var(--cyan)]/20 border border-foreground/10">
              <UserPlus className="h-6 w-6 text-[var(--violet)]" />
            </div>
            <p className="mt-4 text-sm font-medium">No leads captured yet</p>
            <p className="mt-1 text-xs text-muted-foreground">Enable lead capture above — the AI will extract name, email &amp; company from natural chat.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-foreground/[0.03] text-[11px] uppercase tracking-widest text-muted-foreground">
                <tr>
                  <th className="sticky left-0 z-10 bg-background/95 px-4 py-3 backdrop-blur">When</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Company</th>
                  <th className="px-4 py-3">Size</th>
                  <th className="px-4 py-3">Intent</th>
                  <th className="px-4 py-3">Score</th>
                  <th className="px-4 py-3">Webhook</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-foreground/5">
                {leads.map((l: any) => (
                  <tr key={l.id} className="hover:bg-foreground/[0.03]">
                    <td className="sticky left-0 z-10 whitespace-nowrap bg-background/95 px-4 py-3 text-xs text-muted-foreground backdrop-blur">{new Date(l.created_at).toLocaleString()}</td>
                    <td className="px-4 py-3">{l.name ?? <span className="text-muted-foreground">—</span>}</td>
                    <td className="px-4 py-3 font-mono text-xs">{l.email ?? <span className="text-muted-foreground">—</span>}</td>
                    <td className="px-4 py-3">{l.company ?? <span className="text-muted-foreground">—</span>}</td>
                    <td className="px-4 py-3 text-xs">{l.company_size ?? "—"}</td>
                    <td className="px-4 py-3"><span className="rounded-full bg-foreground/5 px-2 py-0.5 text-[10px] uppercase">{l.intent ?? "—"}</span></td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <div className="h-1.5 w-12 rounded-full bg-foreground/10">
                          <div className="h-full rounded-full bg-gradient-to-r from-[var(--violet)] to-[var(--cyan)]" style={{ width: `${l.score ?? 0}%` }} />
                        </div>
                        <span className="text-xs">{l.score ?? 0}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {l.webhook_delivered_at ? <span className="text-emerald-600 dark:text-emerald-400">✓ delivered</span>
                        : l.webhook_last_error ? <span className="text-destructive" title={l.webhook_last_error}>✕ failed</span>
                        : <span className="text-muted-foreground">—</span>}
                    </td>
                    <td className="px-4 py-3">
                      {canManage && (
                        <button onClick={async () => { await del({ data: { workspaceId, leadId: l.id } }); leadsQ.refetch(); }} className="text-muted-foreground hover:text-destructive">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <style>{`.input{width:100%;border-radius:0.75rem;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.05);padding:0.6rem 0.9rem;font-size:0.875rem;outline:none;color:inherit}.input:focus{border-color:var(--violet)}`}</style>
    </div>
  );
}

/* -------------------- INSIGHTS (Unanswered) -------------------- */

function InsightsPane({ workspaceId }: { workspaceId: string }) {
  const list = useServerFn(listUnansweredQuestions);
  const metricsFn = useServerFn(getInsightsMetrics);
  const q = useQuery({ queryKey: ["insights", workspaceId], queryFn: () => list({ data: { workspaceId, limit: 300 } }) });
  const mQ = useQuery({ queryKey: ["insights-metrics", workspaceId], queryFn: () => metricsFn({ data: { workspaceId } }) });
  const clusters = (q.data ?? []) as any[];
  const m = mQ.data as any;

  if (q.isLoading || mQ.isLoading) return <PaneSkeleton title="Insights" subtitle="Conversation health and knowledge gaps from the last 30 days." variant="stats" />;

  const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
  const s = m?.sentiment ?? { positive: 0, neutral: 0, negative: 0, total: 0 };
  const sTotal = s.total || 1;
  const trend = (m?.trend ?? []) as { day: string; count: number }[];
  const trendMax = Math.max(1, ...trend.map((t) => t.count));

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6 md:p-8">
      <PageHeader title="Insights" subtitle="Conversation health, sentiment mix, and knowledge gaps — last 30 days." />

      {/* Top-level KPIs */}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Total chats" value={m?.total_chats ?? 0} />
        <StatCard label="Unanswered rate" value={pct(m?.unanswered_rate ?? 0)} />
        <StatCard label="Escalation rate" value={pct(m?.escalation_rate ?? 0)} />
        <StatCard label="Avg confidence" value={(m?.avg_confidence ?? 0).toFixed(2)} />
      </div>

      {/* Sentiment + Trend */}
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <div className="glass rounded-2xl p-5">
          <div className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">Sentiment mix</div>
          <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-foreground/5">
            <div className="bg-emerald-400" style={{ width: `${(s.positive / sTotal) * 100}%` }} title={`Positive: ${s.positive}`} />
            <div className="bg-foreground/30" style={{ width: `${(s.neutral / sTotal) * 100}%` }} title={`Neutral: ${s.neutral}`} />
            <div className="bg-rose-400" style={{ width: `${(s.negative / sTotal) * 100}%` }} title={`Negative: ${s.negative}`} />
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
            <div><span className="inline-block h-2 w-2 rounded-full bg-emerald-400" /> Positive · {s.positive}</div>
            <div><span className="inline-block h-2 w-2 rounded-full bg-foreground/40" /> Neutral · {s.neutral}</div>
            <div><span className="inline-block h-2 w-2 rounded-full bg-rose-400" /> Negative · {s.negative}</div>
          </div>
        </div>

        <div className="glass rounded-2xl p-5">
          <div className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">Conversation trend (14d)</div>
          <div className="mt-4 flex h-24 items-end gap-1">
            {trend.length === 0 ? (
              <div className="w-full text-center text-xs text-muted-foreground">Not enough data yet.</div>
            ) : trend.map((t) => (
              <div key={t.day} title={`${t.day}: ${t.count}`} className="flex-1 rounded-t bg-gradient-to-t from-[var(--violet)] to-[var(--cyan)]" style={{ height: `${(t.count / trendMax) * 100}%`, minHeight: 2 }} />
            ))}
          </div>
        </div>
      </div>

      {/* Unanswered clusters */}
      <div className="mt-6 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
        Top unanswered questions ({clusters.length} groups)
      </div>
      <div className="glass mt-3 overflow-hidden rounded-2xl">
        {clusters.length === 0 ? (
          <div className="py-16 text-center text-sm text-muted-foreground">
            <Sparkles className="mx-auto h-6 w-6 text-[var(--cyan)]" />
            <p className="mt-2">No unanswered questions yet. Your bot is nailing it.</p>
          </div>
        ) : (
          <ul className="divide-y divide-foreground/5">
            {clusters.slice(0, 20).map((c: any, i: number) => (
              <li key={i} className="px-5 py-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">{c.question}</div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      Last asked {new Date(c.last_at).toLocaleString()} · confidence {c.avg_confidence.toFixed(2)}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 rounded-full bg-[color-mix(in_oklab,var(--violet)_20%,transparent)] px-3 py-1 text-xs font-semibold">
                    {c.count}× asked
                  </div>
                </div>
                {c.samples?.length > 1 && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">Show variants ({c.samples.length})</summary>
                    <ul className="mt-2 space-y-1 pl-4 text-xs text-muted-foreground">
                      {c.samples.map((sm: any) => <li key={sm.id}>· {sm.visitor_message}</li>)}
                    </ul>
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}


function StatCard({ label, value }: { label: string; value: any }) {
  return (
    <div className="glass rounded-xl p-4">
      <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-gradient">{value}</div>
    </div>
  );
}

/* -------------------- SHARED -------------------- */

function PageHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="min-w-0">
      <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{title}</h1>
      <p className="mt-1 text-xs text-muted-foreground sm:text-sm">{subtitle}</p>
    </div>
  );
}

/* -------------------- PROACTIVE NUDGES PANE -------------------- */

function NudgesPane({ workspaceId, canEdit }: { workspaceId: string; canEdit: boolean }) {
  const list = useServerFn(listNudges);
  const upsert = useServerFn(upsertNudge);
  const del = useServerFn(deleteNudge);
  const qc = useQueryClient();
  const nudgesQ = useQuery({
    queryKey: ["nudges", workspaceId],
    queryFn: () => list({ data: { workspaceId } }),
  });
  const [editing, setEditing] = useState<any | null>(null);

  if (nudgesQ.isLoading) return <PaneSkeleton title="Proactive Nudges" subtitle="Contextual prompts shown to visitors at the right moment." variant="cards" />;

  const emptyForm = {
    title: "", message: "", trigger_type: "time_on_page" as const,
    trigger_value: 15, url_pattern: "", cta_label: "", cta_url: "",
    priority: 0, enabled: true,
  };

  const save = async (form: any) => {
    await upsert({ data: { ...form, workspaceId, id: editing?.id } });
    setEditing(null);
    qc.invalidateQueries({ queryKey: ["nudges", workspaceId] });
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this nudge?")) return;
    await del({ data: { id, workspaceId } });
    qc.invalidateQueries({ queryKey: ["nudges", workspaceId] });
  };

  const rows = nudgesQ.data ?? [];

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-6 md:p-8">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 sm:flex sm:items-center sm:justify-between">
        <PageHeader
          title="Proactive Nudges"
          subtitle="Trigger targeted messages by time-on-page, scroll depth, exit intent, or idle detection."
        />
        {canEdit && (
          <button
            onClick={() => setEditing(emptyForm)}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] px-3 py-2 text-xs font-semibold text-[var(--primary-foreground)] min-h-[40px]"
          >
            <Plus className="h-4 w-4" /> New
          </button>
        )}
      </div>

      <ul className="mt-6 space-y-3">
        {rows.length === 0 && (
          <li className="rounded-2xl border border-foreground/10 bg-foreground/[0.03] p-8 text-center text-sm text-muted-foreground">
            No nudges yet. Create one to proactively engage visitors.
          </li>
        )}
        {rows.map((n: any) => (
          <li key={n.id} className="glass rounded-2xl p-4 sm:p-5">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                    n.enabled ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-foreground/5 text-muted-foreground",
                  )}>
                    <span className={cn("h-1.5 w-1.5 rounded-full", n.enabled ? "bg-emerald-400" : "bg-muted-foreground")} />
                    {n.enabled ? "Live" : "Paused"}
                  </span>
                  <span className="text-[10px] uppercase tracking-wider text-[var(--cyan)]">
                    {n.trigger_type.replace(/_/g, " ")} · {n.trigger_value}
                    {n.trigger_type === "scroll_depth" ? "%" : n.trigger_type === "exit_intent" ? "" : "s"}
                  </span>
                </div>
                <div className="mt-2 truncate text-sm font-semibold">{n.title}</div>
                <div className="mt-1 line-clamp-2 text-xs text-muted-foreground">{n.message}</div>
                {n.url_pattern && (
                  <div className="mt-2 truncate font-mono text-[10px] text-muted-foreground">match: {n.url_pattern}</div>
                )}
              </div>
              {canEdit && (
                <div className="flex shrink-0 gap-1">
                  <button onClick={() => setEditing(n)} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-foreground/5" aria-label="Edit">
                    <Settings className="h-4 w-4" />
                  </button>
                  <button onClick={() => remove(n.id)} className="grid h-9 w-9 place-items-center rounded-lg text-destructive hover:bg-destructive/10" aria-label="Delete">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>

      {editing && (
        <NudgeEditor
          initial={editing}
          onSave={save}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function NudgeEditor({ initial, onSave, onClose }: { initial: any; onSave: (f: any) => Promise<void>; onClose: () => void }) {
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!form.title.trim() || !form.message.trim()) return;
    setBusy(true);
    try { await onSave(form); } finally { setBusy(false); }
  };
  const update = (k: string, v: any) => setForm((f: any) => ({ ...f, [k]: v }));

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="glass-strong w-full max-h-[92dvh] overflow-y-auto rounded-t-3xl border border-foreground/10 p-5 sm:max-w-lg sm:rounded-3xl sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-semibold">{initial.id ? "Edit nudge" : "New nudge"}</h3>
          <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-foreground/5">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-3 text-sm">
          <label className="block">
            <span className="text-xs text-muted-foreground">Title</span>
            <input value={form.title} onChange={(e) => update("title", e.target.value)}
              className="mt-1 w-full rounded-lg border border-foreground/10 bg-muted/50 px-3 py-2 text-sm outline-none focus:border-[var(--violet)]/60" />
          </label>
          <label className="block">
            <span className="text-xs text-muted-foreground">Message</span>
            <textarea rows={3} value={form.message} onChange={(e) => update("message", e.target.value)}
              className="mt-1 w-full resize-none rounded-lg border border-foreground/10 bg-muted/50 px-3 py-2 text-sm outline-none focus:border-[var(--violet)]/60" />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs text-muted-foreground">Trigger</span>
              <select value={form.trigger_type} onChange={(e) => update("trigger_type", e.target.value)}
                className="mt-1 w-full rounded-lg border border-foreground/10 bg-muted/50 px-3 py-2 text-sm outline-none">
                <option value="time_on_page">Time on page</option>
                <option value="scroll_depth">Scroll depth</option>
                <option value="exit_intent">Exit intent</option>
                <option value="idle">Idle</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-muted-foreground">
                Value {form.trigger_type === "scroll_depth" ? "(%)" : form.trigger_type === "exit_intent" ? "(ignored)" : "(sec)"}
              </span>
              <input type="number" min={0} max={3600} value={form.trigger_value}
                onChange={(e) => update("trigger_value", Number(e.target.value) || 0)}
                className="mt-1 w-full rounded-lg border border-foreground/10 bg-muted/50 px-3 py-2 text-sm outline-none focus:border-[var(--violet)]/60" />
            </label>
          </div>
          <label className="block">
            <span className="text-xs text-muted-foreground">URL contains (optional)</span>
            <input value={form.url_pattern ?? ""} onChange={(e) => update("url_pattern", e.target.value)}
              placeholder="/pricing"
              className="mt-1 w-full rounded-lg border border-foreground/10 bg-muted/50 px-3 py-2 text-sm outline-none focus:border-[var(--violet)]/60" />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs text-muted-foreground">CTA label</span>
              <input value={form.cta_label ?? ""} onChange={(e) => update("cta_label", e.target.value)}
                className="mt-1 w-full rounded-lg border border-foreground/10 bg-muted/50 px-3 py-2 text-sm outline-none focus:border-[var(--violet)]/60" />
            </label>
            <label className="block">
              <span className="text-xs text-muted-foreground">CTA URL</span>
              <input value={form.cta_url ?? ""} onChange={(e) => update("cta_url", e.target.value)}
                className="mt-1 w-full rounded-lg border border-foreground/10 bg-muted/50 px-3 py-2 text-sm outline-none focus:border-[var(--violet)]/60" />
            </label>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs text-muted-foreground">Priority</span>
              <input type="number" min={0} max={100} value={form.priority}
                onChange={(e) => update("priority", Number(e.target.value) || 0)}
                className="mt-1 w-full rounded-lg border border-foreground/10 bg-muted/50 px-3 py-2 text-sm outline-none focus:border-[var(--violet)]/60" />
            </label>
            <label className="mt-6 flex items-center gap-2">
              <input type="checkbox" checked={form.enabled} onChange={(e) => update("enabled", e.target.checked)} />
              <span className="text-sm">Enabled</span>
            </label>
          </div>
        </div>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button onClick={onClose} className="rounded-xl border border-foreground/10 px-4 py-2.5 text-sm hover:bg-foreground/5">
            Cancel
          </button>
          <button onClick={submit} disabled={busy}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] px-4 py-2.5 text-sm font-semibold text-[var(--primary-foreground)] disabled:opacity-50">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Save nudge
          </button>
        </div>
      </div>
    </div>
  );
}

/* -------------------- ACTIONS PANE -------------------- */

const ACTION_KINDS = [
  { value: "booking", label: "Booking link (Calendly, Cal.com)" },
  { value: "link", label: "External link" },
  { value: "webhook", label: "Webhook (fire-and-forget)" },
  { value: "form", label: "Form (collect fields → webhook)" },
];

function ActionsPane({ workspaceId, canEdit }: { workspaceId: string; canEdit: boolean }) {
  const qc = useQueryClient();
  const listFn = useServerFn(listActions);
  const delFn = useServerFn(deleteAction);
  const q = useQuery({ queryKey: ["actions", workspaceId], queryFn: () => listFn({ data: { workspaceId } }) });
  const [editing, setEditing] = useState<any | null>(null);

  if (q.isLoading) return <PaneSkeleton title="Actions Framework" subtitle="Give your bot real superpowers: booking, forms, webhooks, and links." variant="cards" />;

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-6 md:p-8">
      <PageHeader
        title="Actions Framework"
        subtitle="Give your bot real superpowers: book meetings, capture forms, fire webhooks, and share links mid-conversation."
      />
      <div className="mt-6 flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{(q.data as any[])?.length ?? 0} actions configured</p>
        {canEdit && (
          <button
            onClick={() => setEditing({})}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] px-4 py-2 text-sm font-semibold text-[var(--primary-foreground)] hover:glow-violet"
          >
            <Plus className="h-4 w-4" /> New action
          </button>
        )}
      </div>

      <div className="mt-4 space-y-2">
        {(q.data as any[])?.map((a) => (
          <div key={a.id} className="glass flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-[color-mix(in_oklab,var(--violet)_25%,transparent)] px-2 py-0.5 text-[10px] font-semibold uppercase">{a.kind}</span>
                <span className="font-medium">{a.label}</span>
                {!a.enabled && <span className="text-[10px] text-red-600 dark:text-red-400">DISABLED</span>}
                {a.always_show && <span className="text-[10px] text-emerald-600 dark:text-emerald-400">ALWAYS SHOWN</span>}
              </div>
              {a.description && <p className="mt-1 text-xs text-muted-foreground">{a.description}</p>}
              {a.trigger_phrases?.length > 0 && (
                <p className="mt-1 text-[11px] text-muted-foreground">Triggers: {a.trigger_phrases.join(", ")}</p>
              )}
            </div>
            {canEdit && (
              <div className="flex gap-2">
                <button onClick={() => setEditing(a)} className="rounded-lg border border-foreground/10 px-3 py-1.5 text-xs hover:bg-foreground/5">Edit</button>
                <button onClick={async () => { await delFn({ data: { id: a.id, workspaceId } }); qc.invalidateQueries({ queryKey: ["actions", workspaceId] }); }}
                        className="rounded-lg border border-red-500/30 px-3 py-1.5 text-xs text-red-600 dark:text-red-400 hover:bg-red-500/10">
                  Delete
                </button>
              </div>
            )}
          </div>
        ))}
        {q.data && (q.data as any[]).length === 0 && (
          <div className="glass rounded-2xl p-8 text-center text-sm text-muted-foreground">
            No actions yet. Add one so your bot can help visitors take next steps.
          </div>
        )}
      </div>

      {editing && (
        <ActionEditor
          workspaceId={workspaceId}
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); qc.invalidateQueries({ queryKey: ["actions", workspaceId] }); }}
        />
      )}
    </div>
  );
}

function ActionEditor({ workspaceId, initial, onClose, onSaved }: any) {
  const upsertFn = useServerFn(upsertAction);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    id: initial.id ?? undefined,
    kind: initial.kind ?? "booking",
    label: initial.label ?? "",
    description: initial.description ?? "",
    url: initial.url ?? "",
    webhook_url: initial.webhook_url ?? "",
    webhook_secret: initial.webhook_secret ?? "",
    fields: (initial.fields as any[]) ?? [],
    trigger_phrases: (initial.trigger_phrases ?? []).join(", "),
    always_show: initial.always_show ?? false,
    priority: initial.priority ?? 0,
    enabled: initial.enabled ?? true,
  });

  const save = async () => {
    setBusy(true);
    try {
      await upsertFn({
        data: {
          id: f.id, workspaceId,
          kind: f.kind as any, label: f.label, description: f.description || null,
          url: f.url || null,
          webhook_url: f.webhook_url || null, webhook_secret: f.webhook_secret || null,
          fields: f.fields,
          trigger_phrases: f.trigger_phrases.split(",").map((s: string) => s.trim()).filter(Boolean),
          always_show: f.always_show, priority: Number(f.priority) || 0, enabled: f.enabled,
        },
      });
      onSaved();
    } catch (e) { alert(String(e)); }
    finally { setBusy(false); }
  };

  const addField = () => setF({ ...f, fields: [...f.fields, { name: "field_" + (f.fields.length + 1), label: "New field", type: "text", required: false }] });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="glass-strong w-full max-w-2xl overflow-y-auto rounded-2xl p-6" style={{ maxHeight: "90dvh" }}>
        <div className="mb-4 flex items-center justify-between">
          <div className="text-lg font-semibold">{f.id ? "Edit action" : "New action"}</div>
          <button onClick={onClose} className="rounded-lg p-2 hover:bg-foreground/5"><X className="h-4 w-4" /></button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs sm:col-span-2">Kind
            <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-foreground/10 bg-foreground/5 px-3 py-2 text-sm">
              {ACTION_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
            </select>
          </label>
          <label className="text-xs sm:col-span-2">Label (button text)
            <input value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })}
                   className="mt-1 w-full rounded-lg border border-foreground/10 bg-foreground/5 px-3 py-2 text-sm" />
          </label>
          <label className="text-xs sm:col-span-2">Description
            <input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })}
                   className="mt-1 w-full rounded-lg border border-foreground/10 bg-foreground/5 px-3 py-2 text-sm" />
          </label>
          {(f.kind === "booking" || f.kind === "link") && (
            <label className="text-xs sm:col-span-2">URL (Calendly / external link)
              <input value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })}
                     placeholder="https://calendly.com/you/intro"
                     className="mt-1 w-full rounded-lg border border-foreground/10 bg-foreground/5 px-3 py-2 text-sm" />
            </label>
          )}
          {(f.kind === "webhook" || f.kind === "form") && (
            <>
              <label className="text-xs sm:col-span-2">Webhook URL
                <input value={f.webhook_url} onChange={(e) => setF({ ...f, webhook_url: e.target.value })}
                       placeholder="https://your-app.com/hooks/booking"
                       className="mt-1 w-full rounded-lg border border-foreground/10 bg-foreground/5 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs sm:col-span-2">HMAC secret (optional)
                <input value={f.webhook_secret} onChange={(e) => setF({ ...f, webhook_secret: e.target.value })}
                       className="mt-1 w-full rounded-lg border border-foreground/10 bg-foreground/5 px-3 py-2 text-sm font-mono" />
              </label>
            </>
          )}
          <label className="text-xs sm:col-span-2">Trigger phrases (comma separated)
            <input value={f.trigger_phrases} onChange={(e) => setF({ ...f, trigger_phrases: e.target.value })}
                   placeholder="book a call, schedule meeting, demo"
                   className="mt-1 w-full rounded-lg border border-foreground/10 bg-foreground/5 px-3 py-2 text-sm" />
          </label>
          <label className="text-xs">Priority
            <input type="number" value={f.priority} onChange={(e) => setF({ ...f, priority: Number(e.target.value) })}
                   className="mt-1 w-full rounded-lg border border-foreground/10 bg-foreground/5 px-3 py-2 text-sm" />
          </label>
          <div className="flex items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={f.always_show} onChange={(e) => setF({ ...f, always_show: e.target.checked })} /> Always show
            </label>
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} /> Enabled
            </label>
          </div>
        </div>

        {f.kind === "form" && (
          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase text-muted-foreground">
              Form fields
              <button onClick={addField} className="rounded-lg border border-foreground/10 px-2 py-1 text-[11px] hover:bg-foreground/5"><Plus className="inline h-3 w-3" /> Add</button>
            </div>
            <div className="space-y-2">
              {f.fields.map((fld: any, i: number) => (
                <div key={i} className="grid grid-cols-1 gap-2 rounded-xl border border-foreground/10 bg-foreground/5 p-2 sm:grid-cols-[1fr_1fr_120px_60px_40px] [&>*]:min-w-0">
                  <input placeholder="name" value={fld.name} onChange={(e) => { const c = [...f.fields]; c[i] = { ...fld, name: e.target.value }; setF({ ...f, fields: c }); }}
                         className="rounded-md border border-foreground/10 bg-muted/50 px-2 py-1 text-xs" />
                  <input placeholder="Label" value={fld.label} onChange={(e) => { const c = [...f.fields]; c[i] = { ...fld, label: e.target.value }; setF({ ...f, fields: c }); }}
                         className="rounded-md border border-foreground/10 bg-muted/50 px-2 py-1 text-xs" />
                  <select value={fld.type} onChange={(e) => { const c = [...f.fields]; c[i] = { ...fld, type: e.target.value }; setF({ ...f, fields: c }); }}
                          className="rounded-md border border-foreground/10 bg-muted/50 px-2 py-1 text-xs">
                    {["text", "email", "tel", "textarea"].map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                  <label className="inline-flex items-center gap-1 text-[11px]">
                    <input type="checkbox" checked={fld.required} onChange={(e) => { const c = [...f.fields]; c[i] = { ...fld, required: e.target.checked }; setF({ ...f, fields: c }); }} /> req
                  </label>
                  <button onClick={() => setF({ ...f, fields: f.fields.filter((_: any, j: number) => j !== i) })}
                          className="rounded-md text-red-600 dark:text-red-400 hover:bg-red-500/10"><Trash2 className="h-3 w-3" /></button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button onClick={onClose} className="rounded-xl border border-foreground/10 px-4 py-2.5 text-sm hover:bg-foreground/5">Cancel</button>
          <button onClick={save} disabled={busy || !f.label}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] px-4 py-2.5 text-sm font-semibold text-[var(--primary-foreground)] disabled:opacity-50">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save action
          </button>
        </div>
      </div>
    </div>
  );
}

/* -------------------- ESCALATIONS PANE -------------------- */

function EscalationsPane({ workspaceId, canManage }: { workspaceId: string; canManage: boolean }) {
  const qc = useQueryClient();
  const listFn = useServerFn(listEscalations);
  const resolveFn = useServerFn(resolveEscalation);
  const q = useQuery({ queryKey: ["escalations", workspaceId], queryFn: () => listFn({ data: { workspaceId } }) });

  if (q.isLoading) return <PaneSkeleton title="Human Escalations" subtitle="Conversations where the bot detected frustration or a handoff request." variant="list" />;


  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6 md:p-8">
      <PageHeader title="Human Escalations" subtitle="Conversations where the bot detected frustration or a handoff request." />
      <div className="mt-6 space-y-3">
        {(q.data as any[])?.map((e) => (
          <div key={e.id} className="glass rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <LifeBuoy className="h-4 w-4 text-red-600 dark:text-red-400" />
                <span className="font-medium">{e.reason}</span>
                {e.sentiment !== null && <span className="text-xs text-muted-foreground">sentiment {e.sentiment?.toFixed?.(2)}</span>}
                {e.resolved_at && <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">RESOLVED</span>}
                {!e.resolved_at && e.slack_delivered_at && <span className="rounded-full bg-blue-500/20 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">SLACK SENT</span>}
                {!e.resolved_at && e.email_delivered_at && <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-semibold text-violet-300">EMAIL SENT</span>}
                {!e.resolved_at && e.email_error && <span title={e.email_error} className="rounded-full bg-red-500/20 px-2 py-0.5 text-[10px] font-semibold text-red-700 dark:text-red-300">EMAIL FAILED</span>}
                {!e.resolved_at && e.slack_error && <span title={e.slack_error} className="rounded-full bg-red-500/20 px-2 py-0.5 text-[10px] font-semibold text-red-700 dark:text-red-300">SLACK FAILED</span>}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-muted-foreground">{new Date(e.created_at).toLocaleString()}</span>
                {canManage && (
                  <button
                    onClick={async () => {
                      try {
                        await resolveFn({ data: { id: e.id, workspaceId, resolved: !e.resolved_at } });
                        qc.invalidateQueries({ queryKey: ["escalations", workspaceId] });
                      } catch (e) {
                        alert(e instanceof Error ? e.message : String(e));
                      }
                    }}
                    className="rounded-lg border border-foreground/10 px-3 py-1 text-xs hover:bg-foreground/5"
                  >
                    {e.resolved_at ? "Reopen" : "Mark resolved"}
                  </button>
                )}
              </div>
            </div>
            {e.transcript_excerpt && (
              <pre className="mt-3 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-xl border border-foreground/10 bg-muted/50 p-3 text-[11px] text-muted-foreground">
                {e.transcript_excerpt}
              </pre>
            )}
          </div>
        ))}
        {q.data && (q.data as any[]).length === 0 && (
          <div className="glass rounded-2xl p-10 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--violet)]/20 to-[var(--cyan)]/20 border border-foreground/10">
              <LifeBuoy className="h-6 w-6 text-[var(--cyan)]" />
            </div>
            <p className="mt-4 text-sm font-medium">All clear — no escalations</p>
            <p className="mt-1 text-xs text-muted-foreground">When visitors need a human, they'll appear here. Enable escalation in the Voice &amp; Escalation tab and connect Slack.</p>
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------- VOICE & ESCALATION SETTINGS -------------------- */

const VOICES = ["alloy", "ash", "ballad", "coral", "echo", "sage", "shimmer", "verse"];

function VoiceEscalationPane({ workspaceId, canEdit }: { workspaceId: string; canEdit: boolean }) {
  const get = useServerFn(getWidgetSettings);
  const update = useServerFn(updateWidgetSettings);
  const qc = useQueryClient();
  const s = useQuery({ queryKey: ["settings", workspaceId], queryFn: () => get({ data: { workspaceId } }) });
  const [f, setF] = useState<any>({});
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (s.data) {
      const d = s.data as any;
      setF({
        ...d,
        allowed_webhook_domains_text: Array.isArray(d.allowed_webhook_domains) ? d.allowed_webhook_domains.join("\n") : "",
      });
    }
  }, [s.data]);

  const save = async () => {
    const domains = String(f.allowed_webhook_domains_text ?? "")
      .split(/[\s,]+/)
      .map((d: string) => d.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, ""))
      .filter(Boolean);
    await update({
      data: {
        workspaceId,
        voice_enabled: !!f.voice_enabled,
        voice_id: f.voice_id || "alloy",
        escalation_enabled: !!f.escalation_enabled,
        escalation_email: f.escalation_email || null,
        slack_webhook_url: f.slack_webhook_url || null,
        sentiment_threshold: Number(f.sentiment_threshold ?? -0.3),
        allowed_webhook_domains: domains,
      },
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 1600);
    qc.invalidateQueries({ queryKey: ["settings", workspaceId] });
  };

  if (!s.data) return <PaneSkeleton title="Voice & Escalation" subtitle="Enable voice mode and route frustrated visitors to a human." variant="form" />;

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6 md:p-8">
      <PageHeader title="Voice & Escalation" subtitle="Turn on AI voice replies and route unhappy visitors to a human." />

      <div className="glass rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold"><Mic className="h-4 w-4 text-[var(--cyan)]" /> AI Voice</div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" disabled={!canEdit} checked={!!f.voice_enabled}
                 onChange={(e) => setF({ ...f, voice_enabled: e.target.checked })} />
          Enable voice input (mic) and spoken replies in the widget
        </label>
        <label className="block text-xs">Voice
          <select disabled={!canEdit || !f.voice_enabled} value={f.voice_id ?? "alloy"}
                  onChange={(e) => setF({ ...f, voice_id: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-foreground/10 bg-foreground/5 px-3 py-2 text-sm">
            {VOICES.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </label>
      </div>

      <div className="glass rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold"><LifeBuoy className="h-4 w-4 text-red-600 dark:text-red-400" /> Sentiment &amp; Human Handoff</div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" disabled={!canEdit} checked={!!f.escalation_enabled}
                 onChange={(e) => setF({ ...f, escalation_enabled: e.target.checked })} />
          Enable escalation detection &amp; "Talk to human" button
        </label>
        <label className="block text-xs">Slack Incoming Webhook URL
          <input disabled={!canEdit} value={f.slack_webhook_url ?? ""} onChange={(e) => setF({ ...f, slack_webhook_url: e.target.value })}
                 placeholder="https://hooks.slack.com/services/..."
                 className="mt-1 w-full rounded-lg border border-foreground/10 bg-foreground/5 px-3 py-2 text-sm font-mono" />
        </label>
        <label className="block text-xs">Escalation email (optional, for record)
          <input disabled={!canEdit} value={f.escalation_email ?? ""} onChange={(e) => setF({ ...f, escalation_email: e.target.value })}
                 placeholder="team@company.com"
                 className="mt-1 w-full rounded-lg border border-foreground/10 bg-foreground/5 px-3 py-2 text-sm" />
        </label>
        <label className="block text-xs">Negative sentiment threshold ({Number(f.sentiment_threshold ?? -0.3).toFixed(2)})
          <input disabled={!canEdit} type="range" min={-1} max={0} step={0.05}
                 value={f.sentiment_threshold ?? -0.3}
                 onChange={(e) => setF({ ...f, sentiment_threshold: Number(e.target.value) })}
                 className="mt-1 w-full" />
          <span className="mt-1 block text-muted-foreground">Bot escalates when sentiment ≤ this value.</span>
        </label>
      </div>

      <div className="glass rounded-2xl p-6 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold">🛡️ Webhook Domain Allowlist</div>
        <p className="text-xs text-muted-foreground">
          Restrict which external domains your widget can send webhooks to (lead capture, Slack, action webhooks).
          One domain per line. Use <code className="rounded bg-foreground/10 px-1">*.example.com</code> for all subdomains.
          Leave empty to allow any safe public URL (not recommended for production).
        </p>
        <textarea
          disabled={!canEdit}
          value={f.allowed_webhook_domains_text ?? ""}
          onChange={(e) => setF({ ...f, allowed_webhook_domains_text: e.target.value })}
          placeholder={"hooks.slack.com\napi.mycompany.com\n*.zapier.com"}
          rows={5}
          className="w-full rounded-lg border border-foreground/10 bg-foreground/5 px-3 py-2 text-sm font-mono"
        />
      </div>


      {canEdit && (
        <button onClick={save}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] px-4 py-2.5 text-sm font-semibold text-[var(--primary-foreground)] hover:glow-violet">
          {saved ? <><Check className="h-4 w-4" /> Saved</> : <><Save className="h-4 w-4" /> Save settings</>}
        </button>
      )}
    </div>
  );
}

/* -------------------- AGENTS PANE (Multi-agent routing) -------------------- */

function AgentsPane({ workspaceId, canEdit }: { workspaceId: string; canEdit: boolean }) {
  const qc = useQueryClient();
  const list = useServerFn(listAgents);
  const save = useServerFn(upsertAgent);
  const del = useServerFn(deleteAgent);
  const [editing, setEditing] = useState<any | null>(null);

  const q = useQuery({
    queryKey: ["agents", workspaceId],
    queryFn: () => list({ data: { workspaceId } }),
  });

  const rows = (q.data ?? []) as any[];

  if (q.isLoading) return <PaneSkeleton title="Agents" subtitle="Create specialists that route by intent — sales, support, billing, and more." variant="cards" />;

  const startNew = () =>
    setEditing({
      workspaceId,
      name: "",
      description: "",
      system_prompt: "You are a helpful assistant. Answer strictly from the provided context.",
      tone: "friendly",
      trigger_keywords: [],
      is_default: rows.length === 0,
      enabled: true,
      priority: 0,
    });

  const submit = async () => {
    if (!editing) return;
    try {
      await save({ data: editing });
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["agents", workspaceId] });
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="mx-auto max-w-4xl p-3 sm:p-6 md:p-8">
      <PageHeader
        title="Agents"
        subtitle="Define multiple AI personas (Sales, Support, Onboarding). The router picks the best one per visitor message — keyword trigger first, LLM router as fallback."
      />

      <div className="mt-6 flex items-center justify-between">
        <div className="text-[11px] uppercase tracking-widest text-muted-foreground">
          {rows.length} agent{rows.length === 1 ? "" : "s"} configured
        </div>
        {canEdit && (
          <button
            onClick={startNew}
            className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] px-3 py-1.5 text-xs font-semibold text-[var(--primary-foreground)]"
          >
            <Plus className="h-3 w-3" /> New agent
          </button>
        )}
      </div>

      <ul className="mt-4 space-y-2">
        {rows.map((a: any) => (
          <li key={a.id} className="rounded-xl border border-foreground/10 bg-foreground/[0.03] p-4">
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-foreground/5 p-2">
                <Bot className="h-4 w-4 text-[var(--cyan)]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="text-sm font-semibold">{a.name}</div>
                  {a.is_default && <span className="rounded-full bg-[color-mix(in_oklab,var(--violet)_25%,transparent)] px-2 py-0.5 text-[10px] uppercase tracking-widest text-[var(--violet)]">default</span>}
                  {!a.enabled && <span className="rounded-full bg-foreground/5 px-2 py-0.5 text-[10px] uppercase tracking-widest text-muted-foreground">disabled</span>}
                  <span className="text-[10px] text-muted-foreground">tone: {a.tone}</span>
                </div>
                <div className="mt-1 text-xs text-muted-foreground">{a.description || "(no description)"}</div>
                {a.trigger_keywords?.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {a.trigger_keywords.map((k: string) => (
                      <span key={k} className="rounded-full border border-foreground/10 bg-muted/50 px-2 py-0.5 text-[10px] text-muted-foreground">{k}</span>
                    ))}
                  </div>
                )}
              </div>
              {canEdit && (
                <div className="flex gap-1">
                  <button onClick={() => setEditing({ ...a, workspaceId, trigger_keywords: a.trigger_keywords ?? [] })} className="text-xs text-muted-foreground hover:text-foreground">Edit</button>
                  <button
                    onClick={async () => {
                      if (!confirm(`Delete agent "${a.name}"?`)) return;
                      await del({ data: { id: a.id, workspaceId } });
                      qc.invalidateQueries({ queryKey: ["agents", workspaceId] });
                    }}
                    className="text-xs text-destructive hover:text-red-600 dark:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </li>
        ))}
        {rows.length === 0 && (
          <li className="rounded-xl border border-foreground/5 py-8 text-center text-xs text-muted-foreground">
            No agents yet. Widget will use the global system prompt from AI Tuning tab.
          </li>
        )}
      </ul>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setEditing(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-2xl border border-foreground/10 bg-[#0b0b14] p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold">{editing.id ? "Edit agent" : "New agent"}</h3>
              <button onClick={() => setEditing(null)}><X className="h-4 w-4" /></button>
            </div>
            <div className="space-y-3">
              <label className="block">
                <div className="text-[11px] uppercase tracking-widest text-muted-foreground">Name</div>
                <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="mt-1 w-full rounded-lg border border-foreground/10 bg-muted/50 px-3 py-2 text-sm" placeholder="Sales Agent" />
              </label>
              <label className="block">
                <div className="text-[11px] uppercase tracking-widest text-muted-foreground">Description (helps router pick)</div>
                <input value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className="mt-1 w-full rounded-lg border border-foreground/10 bg-muted/50 px-3 py-2 text-sm" placeholder="Answers pricing, plans, demos, ROI" />
              </label>
              <label className="block">
                <div className="text-[11px] uppercase tracking-widest text-muted-foreground">System prompt</div>
                <textarea value={editing.system_prompt} onChange={(e) => setEditing({ ...editing, system_prompt: e.target.value })} rows={6} className="mt-1 w-full rounded-lg border border-foreground/10 bg-muted/50 px-3 py-2 text-sm font-mono" />
              </label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <div className="text-[11px] uppercase tracking-widest text-muted-foreground">Tone</div>
                  <input value={editing.tone} onChange={(e) => setEditing({ ...editing, tone: e.target.value })} className="mt-1 w-full rounded-lg border border-foreground/10 bg-muted/50 px-3 py-2 text-sm" placeholder="friendly / formal / concise" />
                </label>
                <label className="block">
                  <div className="text-[11px] uppercase tracking-widest text-muted-foreground">Priority</div>
                  <input type="number" value={editing.priority} onChange={(e) => setEditing({ ...editing, priority: Number(e.target.value) || 0 })} className="mt-1 w-full rounded-lg border border-foreground/10 bg-muted/50 px-3 py-2 text-sm" />
                </label>
              </div>
              <label className="block">
                <div className="text-[11px] uppercase tracking-widest text-muted-foreground">Trigger keywords (comma separated)</div>
                <input
                  value={(editing.trigger_keywords ?? []).join(", ")}
                  onChange={(e) => setEditing({ ...editing, trigger_keywords: e.target.value.split(",").map((s: string) => s.trim()).filter(Boolean).slice(0, 20) })}
                  className="mt-1 w-full rounded-lg border border-foreground/10 bg-muted/50 px-3 py-2 text-sm"
                  placeholder="pricing, enterprise, demo"
                />
              </label>
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={editing.is_default} onChange={(e) => setEditing({ ...editing, is_default: e.target.checked })} />
                  Default agent
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={editing.enabled} onChange={(e) => setEditing({ ...editing, enabled: e.target.checked })} />
                  Enabled
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button onClick={() => setEditing(null)} className="rounded-lg border border-foreground/10 px-3 py-1.5 text-xs">Cancel</button>
                <button onClick={submit} className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] px-3 py-1.5 text-xs font-semibold text-[var(--primary-foreground)]">
                  <Save className="h-3 w-3" /> Save
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------- CACHE PANE (Answer cache stats) -------------------- */

function CachePane({ workspaceId, canManage }: { workspaceId: string; canManage: boolean }) {
  const qc = useQueryClient();
  const stats = useServerFn(getAnswerCacheStats);
  const clear = useServerFn(clearAnswerCache);
  const settings = useServerFn(getWidgetSettings);
  const save = useServerFn(updateWidgetSettings);

  const statsQ = useQuery({
    queryKey: ["answer-cache-stats", workspaceId],
    queryFn: () => stats({ data: { workspaceId } }),
    refetchInterval: 15000,
  });
  const settingsQ = useQuery({
    queryKey: ["widget-settings", workspaceId],
    queryFn: () => settings({ data: { workspaceId } }),
  });

  const s: any = statsQ.data ?? { total_entries: 0, total_hits: 0, top_answers: [] };
  const cfg: any = settingsQ.data ?? {};

  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [threshold, setThreshold] = useState<number | null>(null);

  useEffect(() => {
    if (cfg && enabled === null && !settingsQ.isLoading) {
      setEnabled(cfg.answer_cache_enabled ?? true);
      setThreshold(cfg.cache_threshold ?? 0.92);
    }
  }, [cfg, enabled, settingsQ.isLoading]);

  if (statsQ.isLoading || settingsQ.isLoading) return <PaneSkeleton title="Answer Cache" subtitle="Serve repeat questions instantly and cut LLM costs." variant="stats" />;


  const persist = async () => {
    if (enabled === null || threshold === null) return;
    await save({
      data: {
        workspaceId,
        answer_cache_enabled: enabled,
        cache_threshold: Math.min(0.99, Math.max(0.75, threshold)),
      } as any,
    });
    qc.invalidateQueries({ queryKey: ["widget-settings", workspaceId] });
  };

  const totalEntries = Number(s.total_entries ?? 0);
  const totalHits = Number(s.total_hits ?? 0);
  const savedCalls = totalHits; // each hit = 1 LLM+embed call saved
  const top = Array.isArray(s.top_answers) ? s.top_answers : [];

  return (
    <div className="mx-auto max-w-4xl p-3 sm:p-6 md:p-8">
      <PageHeader
        title="Answer Cache"
        subtitle="Semantic cache of past answers. Repeat questions get an instant response — no LLM call, no cost. Threshold controls how similar a question must be to hit cache."
      />

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <CacheStatCard label="Cached answers" value={totalEntries} icon={Rocket} />
        <CacheStatCard label="Cache hits (LLM calls saved)" value={savedCalls} icon={Zap} />
        <CacheStatCard label="Hit rate" value={totalEntries > 0 ? `${Math.round((totalHits / (totalHits + totalEntries)) * 100)}%` : "—"} icon={TrendingDown} />
      </div>

      <div className="mt-6 rounded-2xl border border-foreground/10 bg-foreground/[0.03] p-4">
        <div className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">Settings</div>
        <div className="mt-3 space-y-3">
          <label className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium">Enable answer cache</div>
              <div className="text-xs text-muted-foreground">Skip LLM when a semantically similar answer exists</div>
            </div>
            <input type="checkbox" checked={enabled ?? true} onChange={(e) => setEnabled(e.target.checked)} disabled={!canManage} className="h-4 w-4" />
          </label>
          <label className="block">
            <div className="flex items-center justify-between text-xs">
              <span className="uppercase tracking-widest text-muted-foreground">Similarity threshold</span>
              <span className="text-muted-foreground">{(threshold ?? 0.92).toFixed(2)} (higher = stricter)</span>
            </div>
            <input
              type="range" min={0.75} max={0.99} step={0.01}
              value={threshold ?? 0.92}
              onChange={(e) => setThreshold(Number(e.target.value))}
              disabled={!canManage}
              className="mt-2 w-full"
            />
          </label>
          {canManage && (
            <div className="flex justify-between gap-2">
              <button
                onClick={async () => {
                  if (!confirm("Clear all cached answers? Widget will regenerate them on next question.")) return;
                  await clear({ data: { workspaceId } });
                  qc.invalidateQueries({ queryKey: ["answer-cache-stats", workspaceId] });
                }}
                className="rounded-lg border border-destructive/40 px-3 py-1.5 text-xs text-destructive hover:bg-destructive/10"
              >
                Clear cache
              </button>
              <button onClick={persist} className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] px-3 py-1.5 text-xs font-semibold text-[var(--primary-foreground)]">
                <Save className="h-3 w-3" /> Save settings
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="mt-6">
        <h3 className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">Top cached answers</h3>
        <ul className="mt-3 space-y-2">
          {top.length === 0 && (
            <li className="rounded-xl border border-foreground/5 py-6 text-center text-xs text-muted-foreground">
              Cache is empty. Once visitors ask questions, popular answers will appear here.
            </li>
          )}
          {top.map((row: any) => (
            <li key={row.id} className="rounded-xl border border-foreground/10 bg-foreground/[0.03] p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 truncate text-sm">{row.question}</div>
                <div className="flex shrink-0 items-center gap-2 text-[11px] text-muted-foreground">
                  <span className="rounded-full bg-foreground/5 px-2 py-0.5 font-medium text-[var(--cyan)]">{row.hit_count} hits</span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function CacheStatCard({ label, value, icon: Icon }: { label: string; value: number | string; icon: any }) {
  return (
    <div className="rounded-2xl border border-foreground/10 bg-foreground/[0.03] p-4">
      <div className="flex items-center gap-2 text-[11px] uppercase tracking-widest text-muted-foreground">
        <Icon className="h-3 w-3 text-[var(--violet)]" /> {label}
      </div>
      <div className="mt-2 text-2xl font-semibold text-gradient">{value}</div>
    </div>
  );
}

/* -------------------- AI PLAYGROUND (Test agents + live pipeline) -------------------- */

type PipelineStage = {
  key: "routing" | "cache" | "rag" | "stream" | "done";
  label: string;
  status: "pending" | "active" | "done" | "skip";
  detail?: string;
  meta?: Record<string, any>;
};

type PlayMsg = {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: CitationPill[];
  agent?: { name: string; method: string; keywords: string[]; tone?: string | null } | null;
  cacheHit?: boolean;
  cacheSim?: number | null;
  rag?: { chunks: number; avg: number; top: number } | null;
  stages?: PipelineStage[];
  latencyMs?: number | null;
};

function methodLabel(m: string): string {
  switch (m) {
    case "keyword": return "Keyword match";
    case "llm": return "LLM router";
    case "only": return "Only agent";
    case "default": return "Default fallback";
    case "cache": return "Cache short-circuit";
    case "none": return "No agents (global prompt)";
    default: return m;
  }
}

function methodColor(m: string): string {
  switch (m) {
    case "keyword": return "from-emerald-400 to-teal-400";
    case "llm": return "from-violet-400 to-cyan-400";
    case "cache": return "from-amber-400 to-orange-400";
    case "only": return "from-sky-400 to-indigo-400";
    case "default": return "from-slate-400 to-slate-500";
    default: return "from-slate-400 to-slate-500";
  }
}

function PlaygroundPane({ workspace }: { workspace: { id: string; widget_key: string; company_name: string } }) {
  const [messages, setMessages] = useState<PlayMsg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [sessionId] = useState(() => `pg-${crypto.randomUUID()}`);
  const [showDebug, setShowDebug] = useState(true);

  const reset = () => setMessages([]);

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    const startedAt = performance.now();

    const userMsg: PlayMsg = { id: crypto.randomUUID(), role: "user", content: text };
    const asstId = crypto.randomUUID();
    const initStages: PipelineStage[] = [
      { key: "routing", label: "Routing to agent", status: "active" },
      { key: "cache", label: "Answer cache lookup", status: "pending" },
      { key: "rag", label: "Retrieving knowledge", status: "pending" },
      { key: "stream", label: "AI response streaming", status: "pending" },
      { key: "done", label: "Complete", status: "pending" },
    ];
    const asst: PlayMsg = {
      id: asstId, role: "assistant", content: "", citations: [],
      agent: null, cacheHit: false, rag: null, stages: initStages, latencyMs: null,
    };
    const history = [...messages, userMsg];
    setMessages([...history, asst]);
    setInput("");
    setBusy(true);

    const patch = (fn: (m: PlayMsg) => PlayMsg) => {
      setMessages((prev) => prev.map((m) => (m.id === asstId ? fn(m) : m)));
    };
    const setStage = (key: PipelineStage["key"], status: PipelineStage["status"], detail?: string) => {
      patch((m) => ({
        ...m,
        stages: (m.stages ?? []).map((s) => s.key === key ? { ...s, status, detail } : s),
      }));
    };

    try {
      // Mint a short-lived HMAC widget token first — widget-chat enforces it.
      let widgetToken: string | null = null;
      try {
        const tRes = await fetch("/api/public/widget-token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ widget_key: workspace.widget_key }),
        });
        if (tRes.ok) widgetToken = (await tRes.json()).token ?? null;
      } catch { /* fall through — server will report if enforcement blocks us */ }

      const res = await fetch("/api/public/widget-chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(widgetToken ? { Authorization: `Bearer ${widgetToken}` } : {}),
        },
        body: JSON.stringify({
          widget_key: workspace.widget_key,
          visitor_message: text,
          session_id: sessionId,
          history: history.filter((m) => m.role === "user" || m.role === "assistant")
            .map((m) => ({ role: m.role, content: m.content })),
          client_request_id: asstId,
        }),
      });


      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}: ${await res.text().catch(() => "")}`);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let firstDelta = true;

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

          if (name === "routing") {
            const r = JSON.parse(data);
            patch((m) => ({
              ...m,
              agent: r.agent_name ? { name: r.agent_name, method: r.method, keywords: r.matched_keywords || [], tone: r.tone } : { name: "Global prompt", method: r.method, keywords: [], tone: null },
            }));
            const det = r.agent_name
              ? `${r.agent_name} · ${methodLabel(r.method)}${r.matched_keywords?.length ? ` · [${r.matched_keywords.join(", ")}]` : ""}`
              : methodLabel(r.method);
            setStage("routing", "done", det);
            setStage("cache", "active");
          } else if (name === "cache") {
            const c = JSON.parse(data);
            if (c.hit) {
              patch((m) => ({ ...m, cacheHit: true, cacheSim: c.similarity ?? null }));
              setStage("cache", "done", c.similarity ? `Hit @ ${(c.similarity * 100).toFixed(1)}% similarity` : "Hit");
              setStage("rag", "skip", "Skipped (cache hit)");
              setStage("stream", "active", "Replaying cached answer");
            } else {
              setStage("cache", "done", "Miss");
              setStage("rag", "active");
            }
          } else if (name === "rag") {
            const r = JSON.parse(data);
            patch((m) => ({ ...m, rag: { chunks: r.chunks, avg: r.avg_similarity, top: r.top_similarity } }));
            setStage("rag", "done", `${r.chunks} chunks · top ${(r.top_similarity * 100).toFixed(1)}%`);
            setStage("stream", "active");
          } else if (name === "citations") {
            const cites = JSON.parse(data) as CitationPill[];
            patch((m) => ({ ...m, citations: cites }));
          } else if (name === "delta") {
            const { text: d } = JSON.parse(data);
            if (firstDelta) { firstDelta = false; }
            patch((m) => ({ ...m, content: m.content + d }));
          } else if (name === "done") {
            const elapsed = Math.round(performance.now() - startedAt);
            setStage("stream", "done");
            setStage("done", "done", `${elapsed} ms`);
            patch((m) => ({ ...m, latencyMs: elapsed }));
          } else if (name === "error") {
            const { message: em } = JSON.parse(data);
            setStage("stream", "done", `Error: ${em}`);
          }
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      patch((m) => ({ ...m, content: m.content || `⚠️ ${msg}`, stages: (m.stages ?? []).map(s => s.status === "active" ? { ...s, status: "done", detail: "Failed" } : s) }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex h-full max-w-6xl flex-col p-3 sm:p-6 md:p-8">
      <PageHeader
        title="AI Playground"
        subtitle="Live test the full widget pipeline — agent routing, cache hits, RAG scores, and streaming. Everything a visitor triggers, visualized in real time."
      />

      <div className="mt-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-foreground/10 bg-foreground/[0.03] px-2.5 py-1">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
            Live pipeline
          </span>
          <span className="hidden sm:inline">Session: <span className="font-mono">{sessionId.slice(0, 14)}…</span></span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowDebug((v) => !v)}
            className={cn(
              "flex items-center gap-1.5 rounded-lg border border-foreground/10 px-3 py-1.5 text-xs font-medium transition-all",
              showDebug ? "bg-[color-mix(in_oklab,var(--violet)_20%,transparent)] text-foreground" : "text-muted-foreground hover:bg-foreground/5",
            )}
          >
            <Radar className="h-3.5 w-3.5" /> Debug panel
          </button>
          <button
            onClick={reset}
            disabled={messages.length === 0}
            className="flex items-center gap-1.5 rounded-lg border border-foreground/10 px-3 py-1.5 text-xs text-muted-foreground hover:bg-foreground/5 disabled:opacity-40"
          >
            <RefreshCw className="h-3.5 w-3.5" /> New session
          </button>
        </div>
      </div>

      <div className="mt-4 flex-1 space-y-4 overflow-y-auto pr-1">
        {messages.length === 0 && (
          <div className="glass rounded-2xl p-10 text-center">
            <FlaskConical className="mx-auto h-8 w-8 text-[var(--violet)]" />
            <p className="mt-4 text-sm text-muted-foreground">
              Type a visitor question. Watch which agent gets picked, whether cache hits, RAG scores, and streamed answer — all live.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2 text-xs">
              {["price plan kya hai?", "mera account login nahi ho raha", "hello, kya haal hai?"].map((s) => (
                <button
                  key={s}
                  onClick={() => setInput(s)}
                  className="rounded-full border border-foreground/10 bg-foreground/[0.03] px-3 py-1.5 text-muted-foreground transition-all hover:bg-foreground/10 hover:text-foreground"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        <AnimatePresence initial={false}>
          {messages.map((m) => (
            <motion.div
              key={m.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
            >
              {m.role === "user" ? (
                <div className="flex flex-row-reverse gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-foreground/10 bg-foreground/10 text-xs font-semibold">You</div>
                  <div className="max-w-[85%] rounded-2xl border border-[color-mix(in_oklab,var(--violet)_35%,transparent)] bg-[color-mix(in_oklab,var(--violet)_18%,transparent)] px-4 py-3 text-sm">
                    {m.content}
                  </div>
                </div>
              ) : (
                <div className="flex gap-3">
                  <motion.div
                    layout
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br text-[var(--primary-foreground)]",
                      methodColor(m.agent?.method ?? "default"),
                    )}
                  >
                    <Bot className="h-4 w-4" />
                  </motion.div>

                  <div className="flex-1 space-y-3">
                    {/* Agent badge */}
                    <AnimatePresence>
                      {m.agent && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.9, y: -4 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                          transition={{ type: "spring", stiffness: 260, damping: 22 }}
                          className="flex flex-wrap items-center gap-2"
                        >
                          <span className={cn(
                            "inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r px-2.5 py-1 text-[11px] font-semibold text-[var(--primary-foreground)] shadow-lg",
                            methodColor(m.agent.method),
                          )}>
                            <Bot className="h-3 w-3" /> {m.agent.name}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full border border-foreground/10 bg-foreground/[0.03] px-2 py-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                            <RouteIcon className="h-2.5 w-2.5" /> {methodLabel(m.agent.method)}
                          </span>
                          {m.cacheHit && (
                            <motion.span
                              initial={{ opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0 }}
                              className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300"
                            >
                              <Zap className="h-2.5 w-2.5" /> Cache hit
                            </motion.span>
                          )}
                          {m.latencyMs !== null && m.latencyMs !== undefined && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-foreground/10 bg-foreground/[0.03] px-2 py-0.5 text-[10px] text-muted-foreground">
                              <Cpu className="h-2.5 w-2.5" /> {m.latencyMs} ms
                            </span>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Pipeline timeline */}
                    <AnimatePresence>
                      {showDebug && m.stages && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          className="overflow-hidden"
                        >
                          <div className="glass rounded-xl border border-foreground/5 p-3">
                            <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                              <Layers className="h-3 w-3 text-[var(--violet)]" /> Pipeline
                            </div>
                            <div className="space-y-1.5">
                              {m.stages.map((s) => <StageRow key={s.key} stage={s} />)}
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Message body */}
                    <div className="glass rounded-2xl px-4 py-3">
                      <MessageContent text={m.content || "…"} citations={m.citations ?? []} />
                      {m.citations && m.citations.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-foreground/10 pt-3">
                          <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Sources</span>
                          {m.citations.map((c, i) => <Citation key={i} c={c} />)}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <div className="mt-4 flex items-end gap-2">
        <div className="glass flex-1 rounded-2xl px-4 py-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
            placeholder="Type a visitor question to test agent routing…"
            rows={1}
            className="w-full resize-none bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            style={{ minHeight: 24, maxHeight: 200 }}
          />
        </div>
        <button onClick={send} disabled={busy || !input.trim()} className={cn(
          "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl",
          "bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] text-[var(--primary-foreground)]",
          "transition-all hover:glow-violet disabled:opacity-40",
        )}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}

function StageRow({ stage }: { stage: PipelineStage }) {
  const dot =
    stage.status === "done" ? "bg-emerald-400" :
    stage.status === "active" ? "bg-[var(--violet)] animate-pulse" :
    stage.status === "skip" ? "bg-slate-500" : "bg-foreground/10";
  const text =
    stage.status === "done" ? "text-foreground" :
    stage.status === "active" ? "text-foreground" :
    stage.status === "skip" ? "text-muted-foreground line-through" : "text-muted-foreground";
  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      className="flex items-center gap-2.5 text-xs"
    >
      <span className={cn("h-2 w-2 shrink-0 rounded-full", dot)} />
      <span className={cn("font-medium", text)}>{stage.label}</span>
      {stage.status === "active" && <Loader2 className="h-3 w-3 animate-spin text-[var(--violet)]" />}
      {stage.status === "done" && <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />}
      {stage.detail && (
        <span className="ml-auto truncate text-[10px] text-muted-foreground">{stage.detail}</span>
      )}
    </motion.div>
  );
}

function FirstWorkspaceCreate({ onCreated, signOut }: { onCreated: (id: string) => void; signOut: () => void }) {
  const create = useServerFn(createWorkspace);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const ws: any = await create({ data: { company_name: name.trim() } });
      onCreated(ws.id);
    } catch (e: any) {
      setErr(e?.message ?? "Could not create workspace. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <img src={logoUrl} alt="" className="h-8 w-8" />
            <span className="text-sm font-semibold text-gradient">DocuMind AI</span>
          </div>
          <button onClick={signOut} className="text-xs text-muted-foreground hover:text-foreground">Sign out</button>
        </div>
        <motion.form
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          onSubmit={submit}
          className="glass-strong rounded-3xl p-6 sm:p-8"
        >
          <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-[var(--violet)]">
            <Sparkles className="h-3.5 w-3.5" /> Welcome
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Create your first workspace</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            A workspace holds your knowledge base, widget, team and settings. You can rename it later.
          </p>
          <label className="mt-6 block text-xs font-medium text-muted-foreground">Company / workspace name</label>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Acme Inc."
            maxLength={80}
            className="mt-1.5 w-full rounded-xl border border-border bg-background/60 px-3 py-2.5 text-sm outline-none focus:border-[var(--violet)]"
          />
          {err && <div className="mt-3 rounded-lg bg-destructive/20 px-3 py-2 text-xs text-destructive">{err}</div>}
          <button
            type="submit"
            disabled={!name.trim() || busy}
            className={cn(
              "mt-5 flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition-all",
              name.trim() && !busy
                ? "bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] text-[var(--primary-foreground)] hover:glow-violet"
                : "cursor-not-allowed bg-foreground/10 text-muted-foreground",
            )}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {busy ? "Creating…" : "Create workspace"}
          </button>
        </motion.form>
      </div>
    </div>
  );
}


