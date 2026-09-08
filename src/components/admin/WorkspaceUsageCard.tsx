import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getWorkspaceUsage, type WorkspaceUsage } from "@/lib/usage.functions";
import { Progress } from "@/components/ui/progress";
import { Card } from "@/components/ui/card";

type Props = { workspaceId: string; compact?: boolean };

function pct(used: number, limit: number) {
  if (!limit || limit <= 0) return 0;
  return Math.min(100, Math.round((used / limit) * 100));
}

function Row({ label, used, limit, hint }: { label: string; used: number; limit: number; hint?: string }) {
  const p = pct(used, limit);
  const danger = p >= 90;
  const warn = p >= 75 && p < 90;
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-foreground/90">{label}</span>
        <span
          className={
            "text-sm tabular-nums " +
            (danger ? "text-red-500" : warn ? "text-amber-500" : "text-foreground/70")
          }
        >
          {used.toLocaleString()} / {limit.toLocaleString()}
        </span>
      </div>
      <Progress value={p} className="h-1.5" />
      {hint ? <div className="text-xs text-foreground/50">{hint}</div> : null}
    </div>
  );
}

export function WorkspaceUsageCard({ workspaceId, compact = false }: Props) {
  const fetchUsage = useServerFn(getWorkspaceUsage);
  const q = useQuery({
    queryKey: ["workspace-usage", workspaceId],
    queryFn: () => fetchUsage({ data: { workspaceId } }),
    refetchInterval: 30_000,
    staleTime: 15_000,
  });

  const u = q.data as WorkspaceUsage | null | undefined;


  return (
    <Card className="p-4 md:p-5 border-[var(--violet)]/20 bg-gradient-to-br from-[color-mix(in_oklab,var(--violet)_6%,transparent)] to-transparent">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-foreground">Plan usage</div>
          <div className="text-xs text-foreground/60">
            Plan: <span className="font-medium capitalize text-foreground/80">{u?.plan ?? "—"}</span>
            {u?.resets_at ? <> · resets {new Date(u.resets_at).toLocaleDateString()}</> : null}
          </div>
        </div>
      </div>





      {q.isLoading || !u ? (
        <div className="text-sm text-foreground/50">Loading usage…</div>
      ) : (
        <div className={compact ? "grid gap-3 sm:grid-cols-2" : "grid gap-3 sm:grid-cols-2 lg:grid-cols-3"}>
          <Row label="AI messages (this month)" used={u.ai_used} limit={u.ai_limit} />
          <Row label="Documents (lifetime)" used={u.documents_count} limit={u.documents_limit} />
          <Row label="Crawl URLs (this month)" used={u.crawl_used} limit={u.crawl_limit} />
          <Row label="Widget domains" used={u.domains_count} limit={u.domains_limit} />
          <Row label="Team members" used={u.members_count} limit={u.members_limit} />
        </div>
      )}
    </Card>
  );
}

export default WorkspaceUsageCard;
