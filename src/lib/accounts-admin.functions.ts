// Super-admin only: list every user, their status, and multi-IP signals.
// Suspend/restore updates both the backend account-state kill switch and the
// auth-layer ban flag for defense in depth.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuthActive } from "@/integrations/supabase/require-acceptance";

async function assertSuperAdmin(supabase: any, userId: string) {
  const { data: uinfo } = await supabase.auth.getUser();
  const email = uinfo?.user?.email ?? "";
  const { data: ok } = await supabase.rpc("is_super_admin_user", { _user_id: userId, _email: email });
  if (!ok) throw new Error("Forbidden");
  return { email };
}

export type AccountRow = {
  userId: string;
  email: string | null;
  createdAt: string | null;
  lastSignInAt: string | null;
  status: "active" | "suspended" | "banned" | "locked" | "pending_deletion" | "deleted";
  reason: string | null;
  suspendedUntil: string | null;
  isSuperAdmin: boolean;
  workspaceCount: number;
  workspaceNames: string[];
  loginCount30d: number;
  distinctIps30d: number;
  ipList: { ip: string; last_seen: string; country: string | null; count: number }[];
  multipleIps: boolean;
  lastIp: string | null;
  lastCountry: string | null;
};

export const listAllAccounts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuthActive])
  .handler(async ({ context }): Promise<{ accounts: AccountRow[]; totals: { users: number; suspended: number; multiIp: number } }> => {
    const { supabase, userId } = context as any;
    await assertSuperAdmin(supabase, userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Fetch users (paginate up to 5000)
    const users: any[] = [];
    let page = 1;
    for (;;) {
      const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
      if (error) throw new Error(error.message);
      users.push(...(data?.users ?? []));
      if (!data || (data.users?.length ?? 0) < 200 || page >= 25) break;
      page += 1;
    }

    const userIds = users.map((u) => u.id);
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

    const [{ data: states }, { data: adminRows }, { data: memberRows }, { data: workspaces }, { data: loginRows }] = await Promise.all([
      supabaseAdmin.from("user_account_state").select("*").in("user_id", userIds),
      supabaseAdmin.from("admin_roles").select("user_id, tier").eq("tier", "super_admin").is("revoked_at", null),
      supabaseAdmin.from("workspace_members").select("user_id, workspace_id"),
      supabaseAdmin.from("workspaces").select("id, name"),
      supabaseAdmin
        .from("user_login_events")
        .select("user_id, ip, country, created_at, event")
        .gte("created_at", since)
        .in("user_id", userIds),
    ]);

    const stateById = new Map((states ?? []).map((s: any) => [s.user_id, s]));
    const superAdminSet = new Set((adminRows ?? []).map((r: any) => r.user_id));
    const wsById = new Map((workspaces ?? []).map((w: any) => [w.id, w.name]));
    const wsByUser = new Map<string, Set<string>>();
    for (const m of memberRows ?? []) {
      const s = wsByUser.get(m.user_id) ?? new Set<string>();
      s.add(m.workspace_id);
      wsByUser.set(m.user_id, s);
    }
    const loginsByUser = new Map<string, any[]>();
    for (const l of loginRows ?? []) {
      if (!l.user_id) continue;
      const arr = loginsByUser.get(l.user_id) ?? [];
      arr.push(l);
      loginsByUser.set(l.user_id, arr);
    }

    const accounts: AccountRow[] = users.map((u) => {
      const st: any = stateById.get(u.id);
      const status = (st?.status as AccountRow["status"]) ?? "active";
      const wsIds = Array.from(wsByUser.get(u.id) ?? []);
      const logins = loginsByUser.get(u.id) ?? [];
      const ipMap = new Map<string, { ip: string; last_seen: string; country: string | null; count: number }>();
      for (const l of logins) {
        if (!l.ip) continue;
        const cur = ipMap.get(l.ip);
        if (cur) {
          cur.count += 1;
          if (l.created_at > cur.last_seen) cur.last_seen = l.created_at;
        } else {
          ipMap.set(l.ip, { ip: l.ip, last_seen: l.created_at, country: l.country ?? null, count: 1 });
        }
      }
      const ipList = Array.from(ipMap.values()).sort((a, b) => (a.last_seen < b.last_seen ? 1 : -1));
      const last = ipList[0];
      return {
        userId: u.id,
        email: u.email ?? null,
        createdAt: u.created_at ?? null,
        lastSignInAt: u.last_sign_in_at ?? null,
        status,
        reason: st?.reason ?? null,
        suspendedUntil: st?.suspended_until ?? null,
        isSuperAdmin: superAdminSet.has(u.id),
        workspaceCount: wsIds.length,
        workspaceNames: wsIds.map((id) => wsById.get(id) ?? "").filter(Boolean),
        loginCount30d: logins.length,
        distinctIps30d: ipMap.size,
        ipList,
        multipleIps: ipMap.size >= 2,
        lastIp: last?.ip ?? null,
        lastCountry: last?.country ?? null,
      };
    });

    accounts.sort((a, b) => (a.createdAt && b.createdAt ? (a.createdAt < b.createdAt ? 1 : -1) : 0));

    return {
      accounts,
      totals: {
        users: accounts.length,
        suspended: accounts.filter((a) => a.status !== "active").length,
        multiIp: accounts.filter((a) => a.multipleIps).length,
      },
    };
  });

const suspendSchema = z.object({
  user_id: z.string().uuid(),
  action: z.enum(["suspend", "restore"]),
  reason: z.string().trim().max(1000).optional(),
});

export const setAccountSuspended = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuthActive])
  .inputValidator((i: unknown) => suspendSchema.parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    const { email: actorEmail } = await assertSuperAdmin(supabase, userId);
    if (data.user_id === userId) throw new Error("You cannot suspend your own account.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Never suspend another super admin
    const { data: targetAdmin } = await supabaseAdmin
      .from("admin_roles")
      .select("user_id")
      .eq("user_id", data.user_id)
      .eq("tier", "super_admin")
      .is("revoked_at", null)
      .maybeSingle();
    if (targetAdmin) throw new Error("Cannot suspend a super-admin account.");

    const status = data.action === "suspend" ? "suspended" : "active";
    const reason = data.action === "suspend" ? data.reason ?? "Suspended by super admin" : null;

    // For restore, clear the auth-layer ban first. If this fails, keep the DB
    // kill switch in place so the user is not shown as restored while Auth still
    // blocks them.
    if (data.action === "restore") {
      const { error: unbanError } = await supabaseAdmin.auth.admin.updateUserById(data.user_id, {
        ban_duration: "none",
      } as any);
      if (unbanError) {
        console.error("[setAccountSuspended] auth restore failed", unbanError.message);
        throw new Error("Could not restore this account. Please try again.");
      }
    }

    const { error } = await supabaseAdmin.rpc("set_account_state", {
      _user_id: data.user_id,
      _status: status,
      _reason: reason,
      _suspended_until: null,
      _locked_until: null,
      _restore_deadline: null,
      _actor_user_id: userId,
      _actor_tier: "super_admin",
      _ip: null,
    } as any);
    if (error) {
      console.error("[setAccountSuspended]", error.message);
      throw new Error("Could not update this account. Please try again.");
    }

    // For suspend, the DB status is the source-of-truth kill switch and blocks
    // existing sessions immediately. The Auth ban blocks new sign-ins/token
    // refreshes as an additional layer.
    let authSynced = true;
    if (data.action === "suspend") {
      const { error: banError } = await supabaseAdmin.auth.admin.updateUserById(data.user_id, {
        ban_duration: "876000h",
      } as any);
      if (banError) {
        authSynced = false;
        console.error("[setAccountSuspended] auth ban failed", banError.message);
      }
    }

    await supabaseAdmin.from("admin_audit_log").insert({
      actor_user_id: userId,
      actor_email: actorEmail,
      actor_tier: "super_admin",
      actor_mode: "active",
      action: data.action === "suspend" ? "account.suspend" : "account.restore",
      target_type: "user",
      target_id: data.user_id,
      status: "success",
      after_snapshot: { status, reason, authSynced },
    });

    return { ok: true as const, authSynced };
  });
