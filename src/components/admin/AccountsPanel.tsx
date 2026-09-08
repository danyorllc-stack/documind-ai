import { useEffect, useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Ban, RotateCcw, ShieldAlert, Users, Network, Crown, ChevronDown, ChevronUp, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { listAllAccounts, setAccountSuspended, type AccountRow } from "@/lib/accounts-admin.functions";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

function fmtDate(s: string | null) {
  if (!s) return "—";
  try { return new Date(s).toLocaleString(); } catch { return s; }
}

function StatusBadge({ status }: { status: AccountRow["status"] }) {
  const map: Record<string, string> = {
    active: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20",
    suspended: "bg-amber-500/10 text-amber-500 border-amber-500/20",
    banned: "bg-rose-500/10 text-rose-500 border-rose-500/20",
    locked: "bg-orange-500/10 text-orange-500 border-orange-500/20",
    pending_deletion: "bg-fuchsia-500/10 text-fuchsia-500 border-fuchsia-500/20",
    deleted: "bg-foreground/10 text-muted-foreground border-foreground/10",
  };
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide", map[status])}>
      {status}
    </span>
  );
}

export function AccountsPanel() {
  const qc = useQueryClient();
  const call = useServerFn(listAllAccounts);
  const q = useQuery({ queryKey: ["all-accounts"], queryFn: () => call(), refetchInterval: 30_000 });
  const suspendFn = useServerFn(setAccountSuspended);
  const suspendM = useMutation({
    mutationFn: (v: { user_id: string; action: "suspend" | "restore"; reason?: string }) => suspendFn({ data: v }),
    onSuccess: (result, v) => {
      if (v.action === "suspend" && result?.authSynced === false) {
        toast.warning("Account suspended in the app, but auth-layer ban sync needs retry.");
      } else {
        toast.success(v.action === "suspend" ? "Account suspended" : "Account restored");
      }
      qc.invalidateQueries({ queryKey: ["all-accounts"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "suspended" | "multi_ip" | "admin">("all");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  // Realtime: refetch on any change to account state or login events
  useEffect(() => {
    const channel = supabase
      .channel(`sa-accounts-${Date.now()}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "user_account_state" }, () => {
        qc.invalidateQueries({ queryKey: ["all-accounts"] });
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "user_login_events" }, () => {
        qc.invalidateQueries({ queryKey: ["all-accounts"] });
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [qc]);

  const data = q.data;
  const accounts = data?.accounts ?? [];

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    return accounts.filter((a) => {
      if (filter === "active" && a.status !== "active") return false;
      if (filter === "suspended" && a.status === "active") return false;
      if (filter === "multi_ip" && !a.multipleIps) return false;
      if (filter === "admin" && !a.isSuperAdmin) return false;
      if (!s) return true;
      return (
        (a.email ?? "").toLowerCase().includes(s) ||
        (a.lastIp ?? "").includes(s) ||
        a.workspaceNames.some((n) => n.toLowerCase().includes(s))
      );
    });
  }, [accounts, search, filter]);

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  const doAction = (a: AccountRow, action: "suspend" | "restore") => {
    if (a.isSuperAdmin) { toast.error("Cannot suspend a super-admin"); return; }
    let reason: string | undefined;
    if (action === "suspend") {
      reason = window.prompt("Reason for suspending this account?", "Policy violation") ?? undefined;
      if (!reason) return;
      if (!window.confirm(`Suspend ${a.email}? They lose dashboard access instantly.`)) return;
    } else {
      if (!window.confirm(`Restore access for ${a.email}?`)) return;
    }
    suspendM.mutate({ user_id: a.userId, action, reason });
  };

  if (q.isLoading) return <div className="flex items-center justify-center p-10"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  if (q.isError) return <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-4 text-sm text-rose-500">Failed to load accounts.</div>;

  return (
    <div className="space-y-4">
      {/* Totals */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[
          { label: "Total users", value: data?.totals.users ?? 0, icon: Users, tone: "from-blue-500/20 to-blue-500/5 text-blue-500" },
          { label: "Suspended", value: data?.totals.suspended ?? 0, icon: Ban, tone: "from-amber-500/20 to-amber-500/5 text-amber-500" },
          { label: "Multi-IP (30d)", value: data?.totals.multiIp ?? 0, icon: Network, tone: "from-rose-500/20 to-rose-500/5 text-rose-500" },
        ].map((c) => (
          <div key={c.label} className="relative overflow-hidden rounded-2xl border border-foreground/10 bg-gradient-to-br from-foreground/[0.03] to-transparent p-4">
            <div className={cn("absolute -right-6 -top-6 h-24 w-24 rounded-full bg-gradient-to-br opacity-40 blur-2xl", c.tone)} />
            <div className={cn("relative grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br", c.tone)}>
              <c.icon className="h-4 w-4" />
            </div>
            <div className="relative mt-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">{c.label}</div>
            <div className="relative mt-1 text-2xl font-bold tracking-tight">{c.value}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search email, IP, workspace…"
            className="w-full rounded-lg border border-foreground/10 bg-foreground/[0.03] pl-9 pr-3 py-2 text-sm outline-none focus:border-foreground/30"
          />
        </div>
        <div className="inline-flex flex-wrap rounded-lg border border-foreground/10 bg-foreground/[0.03] p-1">
          {[
            { k: "all", label: "All" },
            { k: "active", label: "Active" },
            { k: "suspended", label: "Suspended" },
            { k: "multi_ip", label: "Multi-IP" },
            { k: "admin", label: "Admins" },
          ].map((o) => (
            <button
              key={o.k}
              onClick={() => setFilter(o.k as any)}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium transition",
                filter === o.k ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-foreground/10">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-foreground/[0.04] text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left">Account</th>
                <th className="px-3 py-2 text-left">Status</th>
                <th className="px-3 py-2 text-left">Last IP</th>
                <th className="px-3 py-2 text-left">IPs (30d)</th>
                <th className="px-3 py-2 text-left">Workspaces</th>
                <th className="px-3 py-2 text-left">Last sign-in</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={7} className="px-3 py-8 text-center text-sm text-muted-foreground">No accounts match.</td></tr>
              )}
              {filtered.map((a) => {
                const open = expanded.has(a.userId);
                return (
                  <>
                    <tr key={a.userId} className="border-t border-foreground/5 hover:bg-foreground/[0.02]">
                      <td className="px-3 py-2 align-top">
                        <button onClick={() => toggle(a.userId)} className="group flex items-start gap-2 text-left">
                          {open ? <ChevronUp className="mt-0.5 h-3.5 w-3.5 text-muted-foreground" /> : <ChevronDown className="mt-0.5 h-3.5 w-3.5 text-muted-foreground" />}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-medium truncate max-w-[220px]">{a.email ?? "—"}</span>
                              {a.isSuperAdmin && <Crown className="h-3 w-3 text-amber-500" />}
                            </div>
                            <div className="text-[11px] text-muted-foreground">Joined {fmtDate(a.createdAt)}</div>
                          </div>
                        </button>
                      </td>
                      <td className="px-3 py-2 align-top"><StatusBadge status={a.status} /></td>
                      <td className="px-3 py-2 align-top font-mono text-xs">
                        {a.lastIp ?? "—"}
                        {a.lastCountry && <span className="ml-1 text-muted-foreground">({a.lastCountry})</span>}
                      </td>
                      <td className="px-3 py-2 align-top">
                        <span className={cn("inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold",
                          a.multipleIps ? "bg-rose-500/10 text-rose-500" : "bg-foreground/5 text-muted-foreground")}>
                          {a.multipleIps && <ShieldAlert className="h-3 w-3" />}
                          {a.distinctIps30d}
                        </span>
                        <span className="ml-1 text-[11px] text-muted-foreground">/ {a.loginCount30d} logins</span>
                      </td>
                      <td className="px-3 py-2 align-top text-xs">{a.workspaceCount}</td>
                      <td className="px-3 py-2 align-top text-xs text-muted-foreground">{fmtDate(a.lastSignInAt)}</td>
                      <td className="px-3 py-2 align-top text-right">
                        {a.status === "active" ? (
                          <button
                            onClick={() => doAction(a, "suspend")}
                            disabled={a.isSuperAdmin || suspendM.isPending}
                            className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-600 hover:bg-amber-500/20 disabled:opacity-40"
                          >
                            <Ban className="h-3 w-3" /> Suspend
                          </button>
                        ) : (
                          <button
                            onClick={() => doAction(a, "restore")}
                            disabled={suspendM.isPending}
                            className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-600 hover:bg-emerald-500/20 disabled:opacity-40"
                          >
                            <RotateCcw className="h-3 w-3" /> Restore
                          </button>
                        )}
                      </td>
                    </tr>
                    {open && (
                      <tr key={`${a.userId}-d`} className="border-t border-foreground/5 bg-foreground/[0.02]">
                        <td colSpan={7} className="px-4 py-3">
                          <div className="grid gap-3 md:grid-cols-2">
                            <div>
                              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Workspaces</div>
                              <div className="mt-1 text-xs">
                                {a.workspaceNames.length ? a.workspaceNames.join(", ") : "—"}
                              </div>
                              {a.reason && (
                                <>
                                  <div className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Suspension reason</div>
                                  <div className="mt-1 text-xs">{a.reason}</div>
                                </>
                              )}
                            </div>
                            <div>
                              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">IP history (30 days)</div>
                              {a.ipList.length === 0 ? (
                                <div className="mt-1 text-xs text-muted-foreground">No login events recorded.</div>
                              ) : (
                                <ul className="mt-1 space-y-1">
                                  {a.ipList.map((ip) => (
                                    <li key={ip.ip} className="flex items-center justify-between rounded-md bg-foreground/[0.04] px-2 py-1 text-xs">
                                      <span className="font-mono">{ip.ip}{ip.country ? ` · ${ip.country}` : ""}</span>
                                      <span className="text-muted-foreground">{ip.count}× · {fmtDate(ip.last_seen)}</span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-[11px] text-muted-foreground">
        Realtime enabled — updates appear instantly as accounts sign in or change status.
      </p>
    </div>
  );
}
