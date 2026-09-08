import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  BarChart3, FlaskConical, Sparkles, Shield, ArrowLeft, Crown,
  Loader2, Play, Pause, CheckCircle2, XCircle, Download, Trash2, Plus,
  MessageSquare, Users, DollarSign, Zap, AlertTriangle, TrendingUp, Smile,
  Building2, ChevronRight, UserCog,
} from "lucide-react";
import { useCurrentWorkspaceId } from "@/hooks/use-workspace";
import {
  getAnalyticsSummary,
  listExperiments, createExperiment, updateExperimentStatus, getExperimentStats,
  listClusters, approveCluster, rejectCluster,
  gdprExport, gdprDelete, listGdprRequests,
  getMyWorkspaceRole,
} from "@/lib/enterprise.functions";
import { listWorkspaces } from "@/lib/workspace.functions";
import { amISuperAdmin } from "@/lib/pro-request.functions";
import { listDataDeletionRequests, processDataDeletionRequest } from "@/lib/data-deletion.functions";
import { ProRequestsPanel } from "@/components/admin/ProRequestsPanel";
import { AccountsPanel } from "@/components/admin/AccountsPanel";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/enterprise")({
  head: () => ({ meta: [{ title: "Enterprise — DocuMind AI" }, { name: "robots", content: "noindex" }] }),
  component: EnterprisePage,
});

type Tab = "analytics" | "experiments" | "clusters" | "compliance" | "pro_requests" | "accounts";

const BASE_TABS: { key: Tab; label: string; icon: any; desc: string }[] = [
  { key: "analytics",   label: "Analytics",     icon: BarChart3,    desc: "Funnel, cost, cache & sentiment" },
  { key: "experiments", label: "A/B Testing",   icon: FlaskConical, desc: "Run widget variant experiments" },
  { key: "clusters",    label: "Auto-Improve",  icon: Sparkles,     desc: "Approve auto-drafted answers" },
];
const SUPER_ADMIN_TABS: { key: Tab; label: string; icon: any; desc: string }[] = [
  { key: "accounts",     label: "Accounts",      icon: UserCog, desc: "All users, multi-IP signals, suspend & restore" },
  { key: "compliance",   label: "GDPR",          icon: Shield,  desc: "Visitor deletion requests & manual erase" },
  { key: "pro_requests", label: "Pro Requests",  icon: Crown,   desc: "Manual Pro access approvals" },
];

function EnterprisePage() {
  const [tab, setTab] = useState<Tab>("analytics");
  const [wsId] = useCurrentWorkspaceId();
  const listWs = useServerFn(listWorkspaces);
  const wsQ = useQuery({ queryKey: ["workspaces"], queryFn: () => listWs() });
  const workspaces = (wsQ.data ?? []) as any[];
  const current = workspaces.find((w) => w.id === wsId) ?? workspaces[0];
  const checkAdmin = useServerFn(amISuperAdmin);
  const adminQ = useQuery({ queryKey: ["am-super-admin"], queryFn: () => checkAdmin() });
  const isSuper = (adminQ.data as any)?.isSuperAdmin === true;
  const getRole = useServerFn(getMyWorkspaceRole);
  const roleQ = useQuery({
    queryKey: ["my-ws-role", current?.id],
    queryFn: () => getRole({ data: { workspace_id: current!.id } }),
    enabled: !!current?.id,
  });
  const myRole = (roleQ.data as any)?.role ?? null;
  const canAccess = isSuper || myRole === "owner" || myRole === "admin";
  const TABS = isSuper ? [...BASE_TABS, ...SUPER_ADMIN_TABS] : BASE_TABS;
  const activeTab = TABS.find((t) => t.key === tab) ?? TABS[0];

  if (wsQ.isLoading || roleQ.isLoading) {
    return <div className="flex min-h-dvh items-center justify-center"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  }
  if (!current) return <div className="p-10">No workspace found.</div>;
  if (!canAccess) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="rounded-2xl border border-border/50 bg-card/50 p-8 shadow-sm backdrop-blur">
          <Shield className="mx-auto mb-3 h-10 w-10 text-[var(--violet)]" />
          <h1 className="text-xl font-semibold">Admins only</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            The Enterprise section is restricted to workspace owners and admins. Ask your workspace owner for access.
          </p>
          <Link to="/app" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-foreground/5 px-4 py-2 text-sm font-medium hover:bg-foreground/10">
            <ArrowLeft className="h-4 w-4" /> Back to app
          </Link>
        </div>
      </div>
    );
  }


  return (
    <div className="min-h-dvh bg-background text-foreground">
      {/* Hero header */}
      <div className="relative overflow-hidden border-b border-foreground/10">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_60%_at_10%_0%,color-mix(in_oklab,var(--violet)_18%,transparent),transparent_70%),radial-gradient(50%_50%_at_100%_0%,color-mix(in_oklab,var(--cyan)_14%,transparent),transparent_70%)]" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:flex sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <Link to="/app" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-foreground/10 bg-background/60 backdrop-blur transition hover:bg-foreground/5">
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Building2 className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{current.company_name}</span>
                </div>
                <h1 className="mt-0.5 truncate bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-2xl font-black tracking-tight text-transparent sm:text-3xl">
                  Enterprise Console
                </h1>
              </div>
            </div>
            <div className="hidden sm:flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-foreground/10 bg-foreground/[0.03] px-3 py-1 text-xs font-medium">
                <span className={cn("h-1.5 w-1.5 rounded-full", isSuper ? "bg-emerald-500" : "bg-[var(--violet)]")} />
                {isSuper ? "Super Admin" : current.plan?.toUpperCase() ?? "PRO"}
              </span>
            </div>
          </div>
          <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
            Analytics, experiments, compliance, and platform controls for <span className="font-semibold text-foreground">{current.company_name}</span>.
          </p>
        </div>
      </div>

      {/* Mobile active-tab chip row (horizontal scroll) */}
      <div className="md:hidden border-b border-foreground/10 bg-background/60 backdrop-blur sticky top-0 z-10">
        <div className="mx-auto max-w-7xl px-3 py-2 overflow-x-auto">
          <div className="flex gap-1.5 w-max">
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={cn(
                  "shrink-0 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition",
                  tab === t.key
                    ? "bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] text-white shadow"
                    : "border border-foreground/10 text-muted-foreground hover:text-foreground",
                )}
              >
                <t.icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-7xl gap-6 px-4 sm:px-6 py-6 md:grid-cols-[260px_minmax(0,1fr)] [&>*]:min-w-0">
        {/* Desktop side nav */}
        <nav className="hidden md:block sticky top-6 self-start space-y-1">
          {TABS.map((t) => {
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={cn(
                  "group relative w-full text-left px-3 py-2.5 rounded-xl flex items-start gap-3 transition",
                  active
                    ? "bg-gradient-to-br from-foreground/[0.06] to-foreground/[0.02] border border-foreground/10 shadow-sm"
                    : "hover:bg-foreground/[0.04]",
                )}
              >
                {active && <span className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r bg-gradient-to-b from-[var(--violet)] to-[var(--cyan)]" />}
                <span className={cn(
                  "grid h-8 w-8 shrink-0 place-items-center rounded-lg transition",
                  active
                    ? "bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] text-white shadow"
                    : "bg-foreground/5 text-muted-foreground group-hover:text-foreground",
                )}>
                  <t.icon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1 pt-0.5">
                  <div className="text-sm font-semibold truncate">{t.label}</div>
                  <div className="text-[11px] text-muted-foreground truncate">{t.desc}</div>
                </div>
                {active && <ChevronRight className="h-3.5 w-3.5 mt-1.5 text-muted-foreground" />}
              </button>
            );
          })}
        </nav>

        <main className="min-w-0">
          {/* Section header */}
          <div className="mb-5 flex items-center gap-3">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] text-white shadow">
              <activeTab.icon className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold truncate">{activeTab.label}</h2>
              <p className="text-xs text-muted-foreground truncate">{activeTab.desc}</p>
            </div>
          </div>

          {tab === "analytics"    && <AnalyticsPanel wsId={current.id} />}
          {tab === "experiments"  && <ExperimentsPanel wsId={current.id} />}
          {tab === "clusters"     && <ClustersPanel wsId={current.id} />}
          {tab === "accounts"     && isSuper && <AccountsPanel />}
          {tab === "compliance"   && isSuper && <CompliancePanel wsId={current.id} />}
          {tab === "pro_requests" && isSuper && <ProRequestsPanel />}
        </main>
      </div>
    </div>
  );
}

/* ---------- Shared card ---------- */
function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn(
      "rounded-2xl border border-foreground/10 bg-gradient-to-br from-foreground/[0.03] to-transparent p-4 sm:p-5 shadow-sm",
      className,
    )}>{children}</div>
  );
}

/* ---------- Analytics ---------- */
const ANALYTICS_META: Record<string, { icon: any; tone: string }> = {
  Conversations:    { icon: MessageSquare, tone: "from-blue-500/20 to-blue-500/5 text-blue-500" },
  Messages:         { icon: Zap,           tone: "from-violet-500/20 to-violet-500/5 text-violet-500" },
  "Leads captured": { icon: Users,         tone: "from-emerald-500/20 to-emerald-500/5 text-emerald-500" },
  Cost:             { icon: DollarSign,    tone: "from-amber-500/20 to-amber-500/5 text-amber-500" },
  "Cache hit rate": { icon: TrendingUp,    tone: "from-cyan-500/20 to-cyan-500/5 text-cyan-500" },
  "Unanswered rate":{ icon: AlertTriangle, tone: "from-orange-500/20 to-orange-500/5 text-orange-500" },
  "Escalation rate":{ icon: AlertTriangle, tone: "from-rose-500/20 to-rose-500/5 text-rose-500" },
  "Avg sentiment":  { icon: Smile,         tone: "from-pink-500/20 to-pink-500/5 text-pink-500" },
};

function AnalyticsPanel({ wsId }: { wsId: string }) {
  const [days, setDays] = useState(30);
  const call = useServerFn(getAnalyticsSummary);
  const q = useQuery({ queryKey: ["analytics", wsId, days], queryFn: () => call({ data: { workspace_id: wsId, days } }) });
  const d: any = q.data;
  const cards = [
    { label: "Conversations",    value: d?.total_conversations ?? 0 },
    { label: "Messages",         value: d?.total_messages ?? 0 },
    { label: "Leads captured",   value: d?.leads_captured ?? 0 },
    { label: "Cost",             value: `$${((d?.cost_cents ?? 0) / 100).toFixed(2)}` },
    { label: "Cache hit rate",   value: `${d?.cache_hit_rate ?? 0}%` },
    { label: "Unanswered rate",  value: `${d?.unanswered_rate ?? 0}%` },
    { label: "Escalation rate",  value: `${d?.escalation_rate ?? 0}%` },
    { label: "Avg sentiment",    value: d?.avg_sentiment ?? "—" },
  ];
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Rolling window over the last {days} days</p>
        <div className="inline-flex rounded-lg border border-foreground/10 bg-foreground/[0.03] p-1">
          {[7, 30, 90].map((n) => (
            <button
              key={n}
              onClick={() => setDays(n)}
              className={cn(
                "rounded-md px-3 py-1 text-xs font-medium transition",
                days === n ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >{n}d</button>
          ))}
        </div>
      </div>
      {q.isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((c) => {
            const meta = ANALYTICS_META[c.label] ?? { icon: BarChart3, tone: "from-foreground/10 to-foreground/5 text-foreground" };
            const Icon = meta.icon;
            return (
              <div key={c.label} className="group relative overflow-hidden rounded-2xl border border-foreground/10 bg-gradient-to-br from-foreground/[0.03] to-transparent p-4 shadow-sm transition hover:shadow-md hover:border-foreground/20">
                <div className={cn("absolute -right-6 -top-6 h-24 w-24 rounded-full bg-gradient-to-br opacity-40 blur-2xl transition group-hover:opacity-70", meta.tone)} />
                <div className="relative flex items-start justify-between">
                  <div className={cn("grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br", meta.tone)}>
                    <Icon className="h-4 w-4" />
                  </div>
                </div>
                <div className="relative mt-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">{c.label}</div>
                <div className="relative mt-1 text-2xl font-bold tracking-tight">{String(c.value)}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ---------- Experiments ---------- */
function ExperimentsPanel({ wsId }: { wsId: string }) {
  const qc = useQueryClient();
  const list = useServerFn(listExperiments);
  const create = useServerFn(createExperiment);
  const setStatus = useServerFn(updateExperimentStatus);
  const q = useQuery({ queryKey: ["experiments", wsId], queryFn: () => list({ data: { workspace_id: wsId } }) });
  const [name, setName] = useState("");
  const [showNew, setShowNew] = useState(false);

  const createM = useMutation({
    mutationFn: () => create({ data: { workspace_id: wsId, name, variant_a: { greeting: "Hi! How can I help?" }, variant_b: { greeting: "Hey! Ask me anything." } } }),
    onSuccess: () => { setName(""); setShowNew(false); qc.invalidateQueries({ queryKey: ["experiments", wsId] }); },
  });
  const statusM = useMutation({
    mutationFn: (v: { id: string; status: any }) => setStatus({ data: { experiment_id: v.id, workspace_id: wsId, status: v.status } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["experiments", wsId] }),
  });

  const rows = (q.data ?? []) as any[];
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Test greeting messages, colors, and prompts across visitor cohorts.</p>
        <button onClick={() => setShowNew((s) => !s)} className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] px-3 py-1.5 text-sm font-semibold text-white shadow transition hover:shadow-md">
          <Plus className="h-4 w-4" /> New experiment
        </button>
      </div>
      {showNew && (
        <Panel className="mb-4 space-y-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Experiment name (e.g. Greeting message test)" className="w-full rounded-lg border border-foreground/10 bg-background px-3 py-2 text-sm" />
          <div className="flex gap-2">
            <button disabled={!name.trim() || createM.isPending} onClick={() => createM.mutate()} className="rounded-lg bg-foreground text-background px-3 py-1.5 text-sm font-medium disabled:opacity-50">Create as draft</button>
            <button onClick={() => setShowNew(false)} className="rounded-lg border border-foreground/10 px-3 py-1.5 text-sm">Cancel</button>
          </div>
        </Panel>
      )}
      {q.isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : rows.length === 0 ? (
        <Panel className="text-center py-10">
          <FlaskConical className="mx-auto h-8 w-8 text-muted-foreground/50" />
          <p className="mt-3 text-sm text-muted-foreground">No experiments yet. Click "New experiment" to start testing.</p>
        </Panel>
      ) : (
        <div className="space-y-2">
          {rows.map((e) => <ExperimentRow key={e.id} exp={e} onStatus={(status) => statusM.mutate({ id: e.id, status })} />)}
        </div>
      )}
    </div>
  );
}

function ExperimentRow({ exp, onStatus }: { exp: any; onStatus: (s: string) => void }) {
  const statsFn = useServerFn(getExperimentStats);
  const [open, setOpen] = useState(false);
  const q = useQuery({ queryKey: ["exp-stats", exp.id], queryFn: () => statsFn({ data: { experiment_id: exp.id } }), enabled: open });
  const statusColor =
    exp.status === "running" ? "bg-emerald-500" :
    exp.status === "paused"  ? "bg-amber-500"   :
    exp.status === "completed" ? "bg-blue-500"  : "bg-foreground/30";
  return (
    <Panel>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className={cn("h-2 w-2 shrink-0 rounded-full", statusColor)} />
            <div className="truncate font-semibold">{exp.name}</div>
          </div>
          <div className="mt-1 text-xs text-muted-foreground truncate">
            {exp.status} · Split {exp.traffic_split}/{100 - exp.traffic_split} · Metric: {exp.primary_metric}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {exp.status !== "running" && <button onClick={() => onStatus("running")} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-foreground/10" title="Run"><Play className="h-4 w-4" /></button>}
          {exp.status === "running" && <button onClick={() => onStatus("paused")} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-foreground/10" title="Pause"><Pause className="h-4 w-4" /></button>}
          <button onClick={() => onStatus("completed")} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-foreground/10" title="Complete"><CheckCircle2 className="h-4 w-4" /></button>
          <button onClick={() => setOpen((o) => !o)} className="rounded-lg border border-foreground/10 px-2 py-1 text-xs font-medium hover:bg-foreground/5">{open ? "Hide" : "Stats"}</button>
        </div>
      </div>
      {open && (
        <div className="mt-3 border-t border-foreground/10 pt-3 overflow-x-auto">
          {q.isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : (
            <table className="w-full min-w-[440px] text-xs">
              <thead className="text-muted-foreground"><tr><th className="text-left py-1">Variant</th><th>Impr</th><th>Engage</th><th>Leads</th><th>Conv</th><th>CSAT</th></tr></thead>
              <tbody>{((q.data ?? []) as any[]).map((s) => (
                <tr key={s.variant} className="border-t border-foreground/5"><td className="py-1.5 font-semibold">{s.variant.toUpperCase()}</td><td className="text-center">{s.impressions}</td><td className="text-center">{s.engagements}</td><td className="text-center">{s.leads}</td><td className="text-center">{s.conversions}</td><td className="text-center">{s.avg_satisfaction ?? "—"}</td></tr>
              ))}</tbody>
            </table>
          )}
        </div>
      )}
    </Panel>
  );
}

/* ---------- Clusters (Auto-Improve) ---------- */
function ClustersPanel({ wsId }: { wsId: string }) {
  const qc = useQueryClient();
  const list = useServerFn(listClusters);
  const approveFn = useServerFn(approveCluster);
  const rejectFn = useServerFn(rejectCluster);
  const q = useQuery({ queryKey: ["clusters", wsId], queryFn: () => list({ data: { workspace_id: wsId } }) });
  const approveM = useMutation({ mutationFn: (v: { cluster_id: string; edited_answer?: string }) => approveFn({ data: { workspace_id: wsId, ...v } }), onSuccess: () => qc.invalidateQueries({ queryKey: ["clusters", wsId] }) });
  const rejectM = useMutation({ mutationFn: (cluster_id: string) => rejectFn({ data: { workspace_id: wsId, cluster_id } }), onSuccess: () => qc.invalidateQueries({ queryKey: ["clusters", wsId] }) });
  const [edits, setEdits] = useState<Record<string, string>>({});
  const rows = (q.data ?? []) as any[];
  const pending = rows.filter((r) => r.status === "pending");
  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">Approved answers are embedded into your Knowledge Base automatically.</p>
      {q.isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : pending.length === 0 ? (
        <Panel className="text-center py-10">
          <Sparkles className="mx-auto h-8 w-8 text-muted-foreground/50" />
          <p className="mt-3 text-sm text-muted-foreground">No pending clusters. The weekly job groups repeat unanswered questions.</p>
        </Panel>
      ) : (
        <div className="space-y-3">
          {pending.map((c) => (
            <Panel key={c.id}>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[var(--violet)]/10 px-2 py-0.5 text-xs font-semibold text-[var(--violet)]">Asked {c.question_count}×</span>
                <span className="text-xs text-muted-foreground">{new Date(c.created_at).toLocaleDateString()}</span>
              </div>
              <div className="mb-3 font-semibold">{c.representative_question}</div>
              <textarea
                defaultValue={c.draft_answer ?? ""}
                onChange={(e) => setEdits((s) => ({ ...s, [c.id]: e.target.value }))}
                rows={4}
                className="w-full rounded-lg border border-foreground/10 bg-background px-3 py-2 text-sm"
                placeholder="Draft answer — edit before approving"
              />
              <div className="mt-2 flex flex-wrap gap-2">
                <button onClick={() => approveM.mutate({ cluster_id: c.id, edited_answer: edits[c.id] })} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-sm font-medium shadow hover:bg-emerald-700"><CheckCircle2 className="h-4 w-4" /> Approve &amp; publish</button>
                <button onClick={() => rejectM.mutate(c.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-foreground/10 px-3 py-1.5 text-sm font-medium hover:bg-foreground/5"><XCircle className="h-4 w-4" /> Reject</button>
              </div>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- Compliance (Super Admin) ---------- */
function CompliancePanel({ wsId }: { wsId: string }) {
  return (
    <div className="space-y-8">
      <DeletionRequestsPanel />
      <ManualGdprPanel wsId={wsId} />
    </div>
  );
}

function DeletionRequestsPanel() {
  const qc = useQueryClient();
  const listFn = useServerFn(listDataDeletionRequests);
  const processFn = useServerFn(processDataDeletionRequest);
  const [filter, setFilter] = useState<"all" | "pending" | "approved" | "rejected">("pending");
  const q = useQuery({
    queryKey: ["ddr", filter],
    queryFn: () => listFn({ data: { status: filter } }),
    refetchInterval: 30000,
  });
  const [notes, setNotes] = useState<Record<string, string>>({});
  const actM = useMutation({
    mutationFn: (v: { id: string; action: "approve" | "reject" }) =>
      processFn({ data: { id: v.id, action: v.action, notes: notes[v.id] || null } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ddr"] }),
  });
  const rows = (q.data ?? []) as any[];
  const pendingCount = rows.filter((r) => r.status === "pending").length;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold">Visitor Deletion Requests</h3>
          <p className="text-xs text-muted-foreground">
            Submitted from the chatbot widget. Approving permanently erases the visitor's leads, chats, and escalations.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {pendingCount > 0 && filter !== "pending" && (
            <span className="rounded-full bg-rose-500/10 px-2 py-0.5 text-xs font-semibold text-rose-500">{pendingCount} pending</span>
          )}
          <div className="inline-flex rounded-lg border border-foreground/10 bg-foreground/[0.03] p-1">
            {(["pending", "approved", "rejected", "all"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setFilter(s)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium capitalize transition",
                  filter === s ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >{s}</button>
            ))}
          </div>
        </div>
      </div>
      {q.isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : rows.length === 0 ? (
        <Panel className="text-center py-8">
          <Shield className="mx-auto h-8 w-8 text-muted-foreground/50" />
          <p className="mt-3 text-sm text-muted-foreground">No {filter === "all" ? "" : filter} requests.</p>
        </Panel>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => {
            const wsName = r.workspaces?.company_name ?? "—";
            const isPending = r.status === "pending";
            return (
              <Panel key={r.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={cn(
                        "rounded-full px-2 py-0.5 text-xs font-semibold capitalize",
                        r.status === "pending"  && "bg-amber-500/10 text-amber-500",
                        r.status === "approved" && "bg-emerald-500/10 text-emerald-500",
                        r.status === "rejected" && "bg-rose-500/10 text-rose-500",
                      )}>{r.status}</span>
                      <span className="truncate text-sm font-semibold">{r.visitor_email}</span>
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {wsName} · {new Date(r.created_at).toLocaleString()}
                      {r.deleted_row_count != null && ` · ${r.deleted_row_count} lead${r.deleted_row_count === 1 ? "" : "s"} deleted`}
                    </div>
                    {r.reason && (
                      <div className="mt-2 rounded-lg bg-foreground/[0.03] border border-foreground/10 p-2 text-xs text-muted-foreground whitespace-pre-wrap">
                        <strong className="text-foreground">Reason:</strong> {r.reason}
                      </div>
                    )}
                    {r.processed_notes && (
                      <div className="mt-2 text-xs text-muted-foreground">
                        <strong>Admin note:</strong> {r.processed_notes}
                      </div>
                    )}
                  </div>
                </div>
                {isPending && (
                  <div className="mt-3 space-y-2 border-t border-foreground/10 pt-3">
                    <textarea
                      value={notes[r.id] ?? ""}
                      onChange={(e) => setNotes((s) => ({ ...s, [r.id]: e.target.value }))}
                      rows={2}
                      placeholder="Optional note to visitor (included in email)"
                      className="w-full rounded-lg border border-foreground/10 bg-background px-3 py-2 text-xs"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        disabled={actM.isPending}
                        onClick={() => {
                          if (confirm(`Permanently delete all data for ${r.visitor_email}? This cannot be undone.`)) {
                            actM.mutate({ id: r.id, action: "approve" });
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-sm font-semibold text-white shadow disabled:opacity-50 hover:bg-rose-700"
                      >
                        <Trash2 className="h-4 w-4" /> Approve &amp; erase
                      </button>
                      <button
                        disabled={actM.isPending}
                        onClick={() => actM.mutate({ id: r.id, action: "reject" })}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-foreground/10 px-3 py-1.5 text-sm font-medium hover:bg-foreground/5"
                      >
                        <XCircle className="h-4 w-4" /> Reject
                      </button>
                    </div>
                  </div>
                )}
              </Panel>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ---------- Manual GDPR (Super Admin fallback) ---------- */
function ManualGdprPanel({ wsId }: { wsId: string }) {
  const qc = useQueryClient();
  const exportFn = useServerFn(gdprExport);
  const deleteFn = useServerFn(gdprDelete);
  const listFn = useServerFn(listGdprRequests);
  const q = useQuery({ queryKey: ["gdpr", wsId], queryFn: () => listFn({ data: { workspace_id: wsId } }) });
  const [email, setEmail] = useState("");
  const [confirm, setConfirm] = useState("");
  const exportM = useMutation({
    mutationFn: () => exportFn({ data: { workspace_id: wsId, email } }),
    onSuccess: (payload) => {
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = `gdpr-${email}.json`; a.click(); URL.revokeObjectURL(url);
      qc.invalidateQueries({ queryKey: ["gdpr", wsId] });
    },
  });
  const deleteM = useMutation({
    mutationFn: () => deleteFn({ data: { workspace_id: wsId, email, confirm: "DELETE" as const } }),
    onSuccess: () => { setEmail(""); setConfirm(""); qc.invalidateQueries({ queryKey: ["gdpr", wsId] }); },
  });
  const rows = (q.data ?? []) as any[];
  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-base font-bold">Manual Export / Erase</h3>
        <p className="text-xs text-muted-foreground">Direct super-admin tools. Prefer the visitor request queue above for standard deletions.</p>
      </div>
      <Panel>
        <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Subject email</label>
        <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="visitor@example.com" className="mt-1.5 w-full rounded-lg border border-foreground/10 bg-background px-3 py-2 text-sm" />
        <div className="mt-3 grid gap-2 sm:grid-cols-[auto_1fr_auto] sm:items-center">
          <button disabled={!email || exportM.isPending} onClick={() => exportM.mutate()} className="inline-flex items-center justify-center gap-2 rounded-lg border border-foreground/10 bg-foreground/[0.03] px-3 py-2 text-sm font-medium disabled:opacity-50 hover:bg-foreground/5">
            <Download className="h-4 w-4" /> Export data (JSON)
          </button>
          <input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder='Type "DELETE" to confirm' className="rounded-lg border border-foreground/10 bg-background px-3 py-2 text-sm" />
          <button disabled={!email || confirm !== "DELETE" || deleteM.isPending} onClick={() => deleteM.mutate()} className="inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 text-white px-3 py-2 text-sm font-semibold shadow disabled:opacity-50 hover:bg-rose-700">
            <Trash2 className="h-4 w-4" /> Erase all data
          </button>
        </div>
      </Panel>

      <div>
        <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">Recent GDPR log</h4>
        {q.isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : rows.length === 0 ? (
          <Panel className="text-center py-6 text-sm text-muted-foreground">No requests logged yet.</Panel>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-foreground/10">
            <table className="w-full min-w-[560px] table-fixed text-sm">
              <thead className="bg-foreground/[0.03] text-xs uppercase tracking-wide text-muted-foreground">
                <tr><th className="sticky left-0 z-10 bg-background/95 px-3 py-2.5 text-left backdrop-blur">Date</th><th className="px-2 text-left">Type</th><th className="px-2 text-left">Subject</th><th className="px-2 text-left">Status</th></tr>
              </thead>
              <tbody>{rows.map((r) => (
                <tr key={r.id} className="border-t border-foreground/5">
                  <td className="sticky left-0 z-10 whitespace-nowrap bg-background/95 px-3 py-2 text-xs backdrop-blur">{new Date(r.created_at).toLocaleString()}</td>
                  <td className="px-2 uppercase text-xs font-semibold whitespace-nowrap">{r.request_type}</td>
                  <td className="px-2 max-w-[200px] truncate sm:max-w-[300px]">{r.subject_identifier}</td>
                  <td className="px-2 whitespace-nowrap"><span className="rounded-full bg-foreground/10 px-2 py-0.5 text-xs capitalize">{r.status}</span></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}


