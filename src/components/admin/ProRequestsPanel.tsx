import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { listProRequests, updateProRequest } from "@/lib/pro-request.functions";

type StatusFilter = "all" | "pending" | "contacted" | "approved" | "declined";
const STATUS_LIST: StatusFilter[] = ["all", "pending", "contacted", "approved", "declined"];

export function ProRequestsPanel() {
  const qc = useQueryClient();
  const list = useServerFn(listProRequests);
  const upd = useServerFn(updateProRequest);
  const [filter, setFilter] = useState<StatusFilter>("pending");
  const q = useQuery({
    queryKey: ["pro-requests", filter],
    queryFn: () => list({ data: { status: filter } }),
  });
  const [selected, setSelected] = useState<any | null>(null);
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<StatusFilter>("pending");

  const mut = useMutation({
    mutationFn: () => upd({ data: { id: selected.id, status: status as any, admin_notes: notes || null } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["pro-requests"] }); setSelected(null); },
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-semibold">Pro access requests</h2>
        <div className="flex gap-1 rounded-lg border border-foreground/10 bg-foreground/[0.02] p-1">
          {STATUS_LIST.map((s) => (
            <button key={s} onClick={() => setFilter(s)} className={`rounded-md px-3 py-1.5 text-xs capitalize ${filter === s ? "bg-foreground/10 font-semibold" : "text-muted-foreground"}`}>{s}</button>
          ))}
        </div>
      </div>

      {q.isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : (
        <div className="overflow-x-auto rounded-xl border border-foreground/10">
          <table className="min-w-full text-sm">
            <thead className="bg-foreground/[0.03] text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left">Workspace</th>
                <th className="px-3 py-2 text-left">Contact</th>
                <th className="px-3 py-2 text-left">Team</th>
                <th className="px-3 py-2 text-left">Status</th>
                <th className="px-3 py-2 text-left">Submitted</th>
                <th className="px-3 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {(q.data as any[] ?? []).map((r) => (
                <tr key={r.id} className="border-t border-foreground/10">
                  <td className="px-3 py-2">{r.workspaces?.company_name ?? "—"}</td>
                  <td className="px-3 py-2">{r.contact_email}</td>
                  <td className="px-3 py-2">{r.team_size ?? "—"}</td>
                  <td className="px-3 py-2 capitalize">{r.status}</td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString()}</td>
                  <td className="px-3 py-2 text-right">
                    <button
                      onClick={() => { setSelected(r); setStatus(r.status); setNotes(r.admin_notes ?? ""); }}
                      className="rounded-md border border-foreground/10 px-2 py-1 text-xs hover:bg-foreground/5"
                    >Manage</button>
                  </td>
                </tr>
              ))}
              {(q.data as any[] ?? []).length === 0 && (
                <tr><td colSpan={6} className="px-3 py-8 text-center text-sm text-muted-foreground">No requests</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onClick={() => setSelected(null)}>
          <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl border border-foreground/10 bg-background p-4 sm:p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold">Manage request</h3>
            <div className="mt-2 space-y-1 text-sm">
              <div><span className="text-muted-foreground">Workspace:</span> {selected.workspaces?.company_name}</div>
              <div><span className="text-muted-foreground">Contact:</span> {selected.contact_email}</div>
              <div><span className="text-muted-foreground">Company:</span> {selected.company ?? "—"}</div>
              <div><span className="text-muted-foreground">Team size:</span> {selected.team_size ?? "—"}</div>
              <div><span className="text-muted-foreground">Docs/month:</span> {selected.monthly_documents ?? "—"}</div>
              <div className="mt-2 rounded-lg border border-foreground/10 bg-foreground/[0.03] p-3 text-sm whitespace-pre-wrap">{selected.use_case}</div>
            </div>
            <div className="mt-4 grid gap-3">
              <label className="text-sm">
                <span className="block mb-1 text-xs text-muted-foreground">Status</span>
                <select value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)} className="w-full rounded-lg border border-foreground/10 bg-background px-3 py-2 text-sm">
                  <option value="pending">pending</option><option value="contacted">contacted</option><option value="approved">approved</option><option value="declined">declined</option>
                </select>
              </label>
              <label className="text-sm">
                <span className="block mb-1 text-xs text-muted-foreground">Admin notes (shared with requester on status change)</span>
                <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} className="w-full rounded-lg border border-foreground/10 bg-background px-3 py-2 text-sm" />
              </label>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setSelected(null)} className="rounded-md border border-foreground/10 px-3 py-1.5 text-sm">Cancel</button>
              <button disabled={mut.isPending} onClick={() => mut.mutate()} className="inline-flex items-center gap-2 rounded-md bg-gradient-to-br from-[var(--violet)] to-[var(--cyan)] px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50">
                {mut.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
