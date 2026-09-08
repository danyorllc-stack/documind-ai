import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Sparkles, CheckCircle2, Clock, MessageSquare, XCircle, Check, Zap, Shield, Users, BarChart3, HeadphonesIcon } from "lucide-react";
import { submitProRequest, getMyProRequest } from "@/lib/pro-request.functions";
import { WorkspaceUsageCard } from "@/components/admin/WorkspaceUsageCard";
import { cn } from "@/lib/utils";

type Props = { workspaceId: string; canSubmit: boolean; defaultEmail?: string };

const STATUS_META: Record<string, { label: string; icon: any; color: string; bg: string }> = {
  pending:   { label: "Pending review",           icon: Clock,          color: "text-amber-600 dark:text-amber-400",   bg: "bg-amber-500/10 border-amber-500/30" },
  contacted: { label: "Team contacted you",       icon: MessageSquare,  color: "text-blue-600 dark:text-blue-400",     bg: "bg-blue-500/10 border-blue-500/30" },
  approved:  { label: "Approved — Pro access granted", icon: CheckCircle2, color: "text-emerald-600 dark:text-emerald-400", bg: "bg-emerald-500/10 border-emerald-500/30" },
  declined:  { label: "Not approved",             icon: XCircle,        color: "text-rose-600 dark:text-rose-400",     bg: "bg-rose-500/10 border-rose-500/30" },
};

const PRO_BENEFITS = [
  { icon: Zap,           title: "10× higher limits",          desc: "More AI messages, documents & crawl URLs per month" },
  { icon: BarChart3,     title: "Advanced analytics",         desc: "A/B testing, cohort funnels, cost breakdowns" },
  { icon: Users,         title: "Team & multi-workspace",     desc: "Invite teammates with role-based access" },
  { icon: Shield,        title: "GDPR export & erasure",      desc: "Compliance tools for enterprise deals" },
  { icon: Sparkles,      title: "Auto-Improve engine",        desc: "AI drafts answers for unanswered questions" },
  { icon: HeadphonesIcon,title: "Priority support",           desc: "Direct line to the DocuMind team" },
];

export function UpgradePanel({ workspaceId, canSubmit, defaultEmail }: Props) {
  const qc = useQueryClient();
  const getMine = useServerFn(getMyProRequest);
  const submit = useServerFn(submitProRequest);
  const q = useQuery({
    queryKey: ["pro-request", workspaceId],
    queryFn: () => getMine({ data: { workspace_id: workspaceId } }),
  });

  const [contactEmail, setContactEmail] = useState(defaultEmail ?? "");
  const [company, setCompany] = useState("");
  const [teamSize, setTeamSize] = useState("");
  const [monthlyDocs, setMonthlyDocs] = useState("");
  const [useCase, setUseCase] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const mut = useMutation({
    mutationFn: async () => {
      setErr(null);
      return submit({
        data: {
          workspace_id: workspaceId,
          contact_email: contactEmail.trim(),
          company: company.trim() || null,
          team_size: teamSize.trim() || null,
          monthly_documents: monthlyDocs.trim() || null,
          use_case: useCase.trim(),
        },
      });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pro-request", workspaceId] }),
    onError: (e: any) => setErr(e?.message ?? String(e)),
  });

  const existing = q.data as any;

  if (q.isLoading) {
    return <div className="flex justify-center p-8"><Loader2 className="h-5 w-5 animate-spin" /></div>;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-2xl border border-foreground/10 bg-gradient-to-br from-[var(--violet)]/10 via-transparent to-[var(--cyan)]/10 p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-gradient-to-br from-[var(--violet)]/30 to-[var(--cyan)]/20 opacity-60 blur-3xl" />
        <div className="relative grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 sm:gap-4">
          <div className="grid h-11 w-11 sm:h-12 sm:w-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] text-white shadow-lg">
            <Sparkles className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-black tracking-tight">Plan &amp; Upgrade</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Request Pro access — requests are reviewed manually by the project operator.
            </p>
          </div>
        </div>
      </div>

      {/* Live usage */}
      <WorkspaceUsageCard workspaceId={workspaceId} />

      {/* Existing status */}

      {existing && (() => {
        const meta = STATUS_META[existing.status] ?? STATUS_META.pending;
        const Icon = meta.icon;
        return (
          <div className={cn("rounded-2xl border p-4 sm:p-5", meta.bg)}>
            <div className={cn("flex flex-wrap items-center gap-2 text-sm font-bold", meta.color)}>
              <Icon className="h-4 w-4 shrink-0" />
              <span>{meta.label}</span>
            </div>
            <div className="mt-2 text-xs text-muted-foreground">
              Submitted {new Date(existing.created_at).toLocaleDateString()} · Contact: <span className="break-all">{existing.contact_email}</span>
            </div>
            {existing.admin_notes && (
              <div className="mt-3 rounded-lg border border-foreground/10 bg-background/70 p-3 text-sm">
                <div className="mb-1 text-xs font-semibold text-muted-foreground">Note from the project operator</div>
                <div className="whitespace-pre-wrap">{existing.admin_notes}</div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Plan comparison */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-foreground/10 bg-foreground/[0.02] p-5">
          <div className="flex items-baseline justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">Current</h3>
            <span className="rounded-full border border-foreground/10 px-2 py-0.5 text-[10px] font-semibold uppercase">Free</span>
          </div>
          <div className="mt-2 text-3xl font-black">$0<span className="text-sm font-medium text-muted-foreground">/mo</span></div>
          <p className="mt-1 text-xs text-muted-foreground">Perfect for getting started &amp; solo builders.</p>
          <ul className="mt-4 space-y-2 text-sm">
            {["Basic AI chat widget", "1 workspace", "Limited documents & messages", "Community support"].map((f) => (
              <li key={f} className="flex items-start gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="text-muted-foreground">{f}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-[var(--violet)]/40 bg-gradient-to-br from-[var(--violet)]/10 to-[var(--cyan)]/5 p-5 shadow-lg">
          <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-gradient-to-br from-[var(--violet)]/30 to-[var(--cyan)]/20 blur-3xl" />
          <div className="relative flex items-baseline justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wide bg-gradient-to-r from-[var(--violet)] to-[var(--cyan)] bg-clip-text text-transparent">Pro</h3>
            <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] px-2 py-0.5 text-[10px] font-bold uppercase text-white shadow">
              <Sparkles className="h-2.5 w-2.5" /> Recommended
            </span>
          </div>
          <div className="relative mt-2 text-3xl font-black">Custom<span className="text-sm font-medium text-muted-foreground"> pricing</span></div>
          <p className="relative mt-1 text-xs text-muted-foreground">Priced per team size &amp; monthly volume.</p>
          <ul className="relative mt-4 grid gap-2.5 text-sm sm:grid-cols-1">
            {PRO_BENEFITS.map((b) => {
              const Icon = b.icon;
              return (
                <li key={b.title} className="flex items-start gap-2.5">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] text-white">
                    <Icon className="h-3 w-3" />
                  </span>
                  <span className="min-w-0">
                    <span className="font-semibold">{b.title}</span>
                    <span className="text-muted-foreground"> — {b.desc}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {/* Request form */}
      {(!existing || existing.status === "declined") && (
        <form
          onSubmit={(e) => { e.preventDefault(); if (!canSubmit) return; mut.mutate(); }}
          className="rounded-2xl border border-foreground/10 bg-gradient-to-br from-foreground/[0.03] to-transparent p-5 sm:p-6 space-y-4 shadow-sm"
        >
          <div>
            <h3 className="text-base sm:text-lg font-bold">Request Pro access</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">Takes about 30 seconds. We usually reply within 1 business day.</p>
          </div>

          {!canSubmit && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-400">
              Only the workspace owner can request Pro access.
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-muted-foreground">Contact email</span>
              <input required type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} className="w-full rounded-lg border border-foreground/10 bg-background px-3 py-2 text-sm" />
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-muted-foreground">Company (optional)</span>
              <input value={company} onChange={(e) => setCompany(e.target.value)} className="w-full rounded-lg border border-foreground/10 bg-background px-3 py-2 text-sm" />
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-muted-foreground">Team size</span>
              <select value={teamSize} onChange={(e) => setTeamSize(e.target.value)} className="w-full rounded-lg border border-foreground/10 bg-background px-3 py-2 text-sm">
                <option value="">Select…</option><option>1–5</option><option>6–20</option><option>21–100</option><option>100+</option>
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-muted-foreground">Documents / month</span>
              <select value={monthlyDocs} onChange={(e) => setMonthlyDocs(e.target.value)} className="w-full rounded-lg border border-foreground/10 bg-background px-3 py-2 text-sm">
                <option value="">Select…</option><option>&lt; 100</option><option>100–1k</option><option>1k–10k</option><option>10k+</option>
              </select>
            </label>
          </div>
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-muted-foreground">What are you building? (min 10 chars)</span>
            <textarea required minLength={10} value={useCase} onChange={(e) => setUseCase(e.target.value)} rows={4} className="w-full rounded-lg border border-foreground/10 bg-background px-3 py-2 text-sm" />
          </label>
          {err && <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">{err}</div>}
          <button type="submit" disabled={!canSubmit || mut.isPending} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] px-4 py-2.5 text-sm font-bold text-white shadow-lg transition hover:shadow-xl disabled:opacity-50 sm:w-auto">
            {mut.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Request Pro access →
          </button>
        </form>
      )}
    </div>
  );
}
