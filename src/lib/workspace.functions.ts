import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuthAccepted as requireSupabaseAuth } from "@/integrations/supabase/require-acceptance";
import { z } from "zod";

/**
 * Never leak raw Postgres / Supabase error text to the browser — it can
 * expose table names, column names, and internal constraints. Log the full
 * error server-side and rethrow a generic message the client can safely see.
 */
function dbFail(error: unknown, publicMessage = "Operation failed"): Error {
  console.error("[workspace.functions] db error:", error);
  return new Error(publicMessage);
}


async function assertMember(supabase: any, userId: string, workspaceId: string) {
  const { data, error } = await supabase
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw dbFail(error);
  if (!data) throw new Error("Forbidden: not a workspace member");
  return data.role as "owner" | "admin" | "member";
}

/**
 * MFA step-up gate for privileged actions (F-08).
 * If the user has ANY verified MFA factor enrolled, the current session MUST
 * be at aal2. If they have no factor enrolled, aal1 is acceptable (they simply
 * haven't opted in yet). Throws a structured error the client detects and
 * routes to the /two-factor challenge screen.
 */
async function assertAal2IfEnrolled(userId: string, claims: any) {
  const aal = claims?.aal ?? "aal1";
  if (aal === "aal2") return; // already stepped up
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: userWithFactors } = await supabaseAdmin.auth.admin.getUserById(userId);
  const verified = (userWithFactors?.user?.factors ?? []).filter(
    (f: any) => f.status === "verified",
  );
  if (verified.length > 0) {
    const err = new Error("MFA_STEP_UP_REQUIRED");
    (err as any).code = "MFA_STEP_UP_REQUIRED";
    throw err;
  }
}

async function assertAdmin(supabase: any, userId: string, workspaceId: string, claims?: any) {
  const role = await assertMember(supabase, userId, workspaceId);
  if (role !== "owner" && role !== "admin") throw new Error("Forbidden: admin only");
  if (claims) await assertAal2IfEnrolled(userId, claims);
}

export const listWorkspaces = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context as any;
    const { data, error } = await supabase
      .from("workspace_members")
      .select("role, workspaces!inner(id, company_name, widget_key, owner_id, created_at)")
      .eq("user_id", userId);
    if (error) throw dbFail(error);
    return (data ?? []).map((m: any) => ({
      id: m.workspaces.id,
      company_name: m.workspaces.company_name,
      widget_key: m.workspaces.widget_key,
      owner_id: m.workspaces.owner_id,
      role: m.role as "owner" | "admin" | "member",
    }));
  });

export const createWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ company_name: z.string().min(1).max(80) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context as any;
    const { data: ws, error } = await supabase
      .rpc("create_workspace_with_owner", { _company_name: data.company_name })
      .single();
    if (error) throw dbFail(error);
    return ws;
  });

export const renameWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid(), company_name: z.string().min(1).max(80) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertAdmin(supabase, userId, data.workspaceId, (context as any).claims);
    const { error } = await supabase.from("workspaces").update({ company_name: data.company_name }).eq("id", data.workspaceId);
    if (error) throw dbFail(error);
    return { ok: true };
  });

export const rotateWidgetKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context as any;
    // Authorization enforced INSIDE the DB function itself
    // (private.is_workspace_admin), so this call cannot bypass the check
    // even if app-side role plumbing regresses. The RPC returns the new key.
    const { data: newKey, error } = await supabase.rpc("rotate_widget_key", {
      _workspace_id: data.workspaceId,
    });
    if (error) throw dbFail(error, error.message?.includes("forbidden") ? "Forbidden" : "Rotation failed");
    return { widget_key: newKey as string };
  });

// Phase 4: rotate per-workspace HMAC signing secret used to verify
// end-user identity tokens embedded in the widget. Returns the new
// secret ONCE — callers should surface it to the admin immediately.
export const rotateWidgetSigningSecret = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertAdmin(supabase, userId, data.workspaceId, (context as any).claims);
    const { data: secret, error } = await supabase.rpc("rotate_widget_signing_secret", {
      _workspace_id: data.workspaceId,
    });
    if (error) throw dbFail(error);
    return { signing_secret: secret as string };
  });

// Phase 4: fetch the current signing secret (admin only, one-way read
// for display in settings). Kept separate from getWidgetSettings so the
// column stays out of the general widget-settings payload.
export const getWidgetSigningSecret = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertAdmin(supabase, userId, data.workspaceId, (context as any).claims);
    const { data: row, error } = await supabase
      .from("widget_settings")
      .select("widget_signing_secret")
      .eq("workspace_id", data.workspaceId)
      .maybeSingle();
    if (error) throw dbFail(error);
    return { signing_secret: (row?.widget_signing_secret as string | null) ?? null };
  });


export const getWidgetSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    const role = await assertMember(supabase, userId, data.workspaceId);
    const selectColumns =
      role === "owner" || role === "admin"
        ? "*"
        : [
            "workspace_id",
            "bot_name",
            "greeting_message",
            "primary_color",
            "ai_system_prompt",
            "lead_capture_enabled",
            "qualification_prompt",
            "allowed_origins",
            "unanswered_threshold",
            "escalation_enabled",
            "sentiment_threshold",
            "voice_enabled",
            "voice_id",
            "hide_branding",
          ].join(",");
    const isAdmin = role === "owner" || role === "admin";
    const client: any = isAdmin
      ? (await import("@/integrations/supabase/client.server")).supabaseAdmin
      : supabase;
    const { data: s, error } = await client
      .from("widget_settings")
      .select(selectColumns)
      .eq("workspace_id", data.workspaceId)
      .single();
    if (error) throw dbFail(error);
    return s;

  });

export const updateWidgetSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    workspaceId: z.string().uuid(),
    bot_name: z.string().min(1).max(60).optional(),
    greeting_message: z.string().min(1).max(300).optional(),
    primary_color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    ai_system_prompt: z.string().min(10).max(4000).optional(),
    lead_capture_enabled: z.boolean().optional(),
    lead_webhook_url: z.string().url().max(500).nullable().optional(),
    lead_webhook_secret: z.string().max(200).nullable().optional(),
    qualification_prompt: z.string().min(10).max(2000).optional(),
    allowed_origins: z.array(z.string().min(1).max(200)).max(20).optional(),
    unanswered_threshold: z.number().min(0).max(1).optional(),
    slack_webhook_url: z.string().url().max(500).nullable().optional(),
    escalation_email: z.string().email().max(200).nullable().optional(),
    escalation_enabled: z.boolean().optional(),
    sentiment_threshold: z.number().min(-1).max(1).optional(),
    voice_enabled: z.boolean().optional(),
    voice_id: z.string().min(1).max(60).optional(),
    hide_branding: z.boolean().optional(),
    allowed_webhook_domains: z.array(z.string().min(1).max(200)).max(30).optional(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertAdmin(supabase, userId, data.workspaceId, (context as any).claims);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { workspaceId, ...patch } = data;
    const { error } = await supabaseAdmin.from("widget_settings").update(patch).eq("workspace_id", workspaceId);
    if (error) throw dbFail(error);
    return { ok: true };
  });


export const listLeads = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid(), limit: z.number().min(1).max(500).default(200) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertMember(supabase, userId, data.workspaceId);
    const { data: rows, error } = await supabase
      .from("widget_leads")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (error) throw dbFail(error);
    return rows;
  });

export const deleteLead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid(), leadId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertAdmin(supabase, userId, data.workspaceId, (context as any).claims);
    await supabase.from("widget_leads").delete().eq("id", data.leadId).eq("workspace_id", data.workspaceId);
    return { ok: true };
  });

export const listUnansweredQuestions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid(), limit: z.number().min(1).max(500).default(200) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertMember(supabase, userId, data.workspaceId);
    const { data: rows, error } = await supabase
      .from("visitor_chats")
      .select("id, visitor_message, ai_response, confidence, created_at")
      .eq("workspace_id", data.workspaceId)
      .eq("was_unanswered", true)
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (error) throw dbFail(error);

    // Group by normalized question
    const groups = new Map<string, { question: string; count: number; last_at: string; avg_confidence: number; samples: any[] }>();
    for (const r of rows ?? []) {
      const norm = (r.visitor_message || "").toLowerCase().replace(/[^\w\s]/g, "").replace(/\s+/g, " ").trim().slice(0, 120);
      if (!norm) continue;
      const g = groups.get(norm);
      if (g) {
        g.count += 1;
        g.avg_confidence = (g.avg_confidence * (g.count - 1) + (r.confidence ?? 0)) / g.count;
        if (g.samples.length < 3) g.samples.push(r);
      } else {
        groups.set(norm, {
          question: r.visitor_message,
          count: 1,
          last_at: r.created_at,
          avg_confidence: r.confidence ?? 0,
          samples: [r],
        });
      }
    }
    return Array.from(groups.values()).sort((a, b) => b.count - a.count || +new Date(b.last_at) - +new Date(a.last_at));
  });

export const getInsightsMetrics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertMember(supabase, userId, data.workspaceId);
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const { data: rows, error } = await supabase
      .from("visitor_chats")
      .select("confidence, sentiment, was_unanswered, escalated, created_at")
      .eq("workspace_id", data.workspaceId)
      .gte("created_at", since)
      .limit(5000);
    if (error) throw dbFail(error);
    const list = rows ?? [];
    const total = list.length;
    let unanswered = 0, escalated = 0, sConf = 0, cConf = 0;
    let pos = 0, neu = 0, neg = 0;
    const perDay = new Map<string, number>();
    for (const r of list) {
      if (r.was_unanswered) unanswered++;
      if (r.escalated) escalated++;
      if (typeof r.confidence === "number") { sConf += r.confidence; cConf++; }
      const s = typeof r.sentiment === "number" ? r.sentiment : null;
      if (s !== null) { if (s > 0.2) pos++; else if (s < -0.2) neg++; else neu++; }
      const day = (r.created_at as string).slice(0, 10);
      perDay.set(day, (perDay.get(day) ?? 0) + 1);
    }
    const trend = Array.from(perDay.entries()).sort((a, b) => a[0].localeCompare(b[0])).slice(-14).map(([day, count]) => ({ day, count }));
    return {
      total_chats: total,
      unanswered_count: unanswered,
      unanswered_rate: total ? unanswered / total : 0,
      escalated_count: escalated,
      escalation_rate: total ? escalated / total : 0,
      avg_confidence: cConf ? sConf / cConf : 0,
      sentiment: { positive: pos, neutral: neu, negative: neg, total: pos + neu + neg },
      trend,
    };
  });




export const listDocuments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertMember(supabase, userId, data.workspaceId);
    const { data: docs, error } = await supabase.from("documents").select("*").eq("workspace_id", data.workspaceId).order("created_at", { ascending: false });
    if (error) throw dbFail(error);
    return docs;
  });

export const deleteDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid(), documentId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    const role = await assertMember(supabase, userId, data.workspaceId);
    if (role !== "owner" && role !== "admin") {
      throw new Error("Only workspace admins can delete documents");
    }
    const { error } = await supabase.from("documents").delete().eq("id", data.documentId).eq("workspace_id", data.workspaceId);
    if (error) throw dbFail(error);
    return { ok: true };
  });

export const listMembers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertMember(supabase, userId, data.workspaceId);
    const { data: members, error } = await supabase
      .from("workspace_members")
      .select("id, role, user_id, created_at")
      .eq("workspace_id", data.workspaceId);
    if (error) throw dbFail(error);
    // Admin-only: attach emails via admin API
    const role = await assertMember(supabase, userId, data.workspaceId);
    if (role === "owner" || role === "admin") {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const enriched = await Promise.all(
        (members ?? []).map(async (m: any) => {
          const { data: u } = await supabaseAdmin.auth.admin.getUserById(m.user_id);
          return { ...m, email: u?.user?.email ?? "" };
        })
      );
      return enriched;
    }
    return members;
  });

export const listInvites = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertAdmin(supabase, userId, data.workspaceId, (context as any).claims);
    const { data: invites, error } = await supabase
      .from("workspace_invites")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .is("accepted_at", null)
      .order("created_at", { ascending: false });
    if (error) throw dbFail(error);
    return invites;
  });

export const inviteMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    workspaceId: z.string().uuid(),
    email: z.string().email(),
    role: z.enum(["admin", "member"]),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertAdmin(supabase, userId, data.workspaceId, (context as any).claims);
    const { data: invite, error } = await supabase
      .from("workspace_invites")
      .insert({ workspace_id: data.workspaceId, email: data.email.toLowerCase(), role: data.role, invited_by: userId })
      .select()
      .single();
    if (error) throw dbFail(error);
    return invite;
  });

export const revokeInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid(), inviteId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertAdmin(supabase, userId, data.workspaceId, (context as any).claims);
    await supabase.from("workspace_invites").delete().eq("id", data.inviteId).eq("workspace_id", data.workspaceId);
    return { ok: true };
  });

export const removeMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid(), memberId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertAdmin(supabase, userId, data.workspaceId, (context as any).claims);
    await supabase.from("workspace_members").delete().eq("id", data.memberId).eq("workspace_id", data.workspaceId);
    return { ok: true };
  });

export const acceptInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ token: z.string().min(10) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId, claims } = context as any;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: invite, error } = await supabaseAdmin
      .from("workspace_invites")
      .select("*")
      .eq("token", data.token)
      .maybeSingle();
    if (error) throw dbFail(error);
    if (!invite) throw new Error("Invite not found");
    if (invite.accepted_at) throw new Error("Invite already used");
    if (new Date(invite.expires_at) < new Date()) throw new Error("Invite expired");
    const email = (claims?.email ?? "").toLowerCase();
    if (!email) {
      throw new Error("This invite requires an email-based account. Please sign in with the invited email address.");
    }
    if (email !== invite.email.toLowerCase()) {
      throw new Error(`This invite is for ${invite.email}. Please sign in with that email.`);
    }
    await supabaseAdmin.from("workspace_members").insert({
      workspace_id: invite.workspace_id,
      user_id: userId,
      role: invite.role,
    });
    await supabaseAdmin.from("workspace_invites").update({ accepted_at: new Date().toISOString() }).eq("id", invite.id);
    return { workspace_id: invite.workspace_id };
  });

export const listChatLogs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid(), limit: z.number().min(1).max(200).default(100) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertMember(supabase, userId, data.workspaceId);
    const { data: logs, error } = await supabase
      .from("visitor_chats")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (error) throw dbFail(error);
    return logs;
  });

/* -------------------- PROACTIVE NUDGES -------------------- */

const nudgeTriggerEnum = z.enum(["time_on_page", "exit_intent", "scroll_depth", "idle"]);

export const listNudges = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertMember(supabase, userId, data.workspaceId);
    const { data: rows, error } = await supabase
      .from("proactive_nudges")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .order("priority", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) throw dbFail(error);
    return rows;
  });

export const upsertNudge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    id: z.string().uuid().optional(),
    workspaceId: z.string().uuid(),
    title: z.string().min(1).max(120),
    message: z.string().min(1).max(500),
    trigger_type: nudgeTriggerEnum,
    trigger_value: z.number().int().min(0).max(3600).default(15),
    url_pattern: z.string().max(500).nullable().optional(),
    cta_label: z.string().max(60).nullable().optional(),
    cta_url: z.string().max(500).url().refine((v) => /^https?:\/\//i.test(v), "Only http(s) URLs allowed").nullable().optional().or(z.literal("")),
    priority: z.number().int().min(0).max(100).default(0),
    enabled: z.boolean().default(true),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertAdmin(supabase, userId, data.workspaceId, (context as any).claims);
    const payload: any = {
      workspace_id: data.workspaceId,
      title: data.title,
      message: data.message,
      trigger_type: data.trigger_type,
      trigger_value: data.trigger_value,
      url_pattern: data.url_pattern || null,
      cta_label: data.cta_label || null,
      cta_url: data.cta_url || null,
      priority: data.priority,
      enabled: data.enabled,
    };
    if (data.id) {
      const { data: row, error } = await supabase
        .from("proactive_nudges")
        .update(payload)
        .eq("id", data.id)
        .eq("workspace_id", data.workspaceId)
        .select()
        .single();
      if (error) throw dbFail(error);
      return row;
    }
    const { data: row, error } = await supabase
      .from("proactive_nudges")
      .insert(payload)
      .select()
      .single();
    if (error) throw dbFail(error);
    return row;
  });

export const deleteNudge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertAdmin(supabase, userId, data.workspaceId, (context as any).claims);
    const { error } = await supabase
      .from("proactive_nudges")
      .delete()
      .eq("id", data.id)
      .eq("workspace_id", data.workspaceId);
    if (error) throw dbFail(error);
    return { ok: true };
  });

/* -------------------- ACTIONS FRAMEWORK -------------------- */

const actionKindEnum = z.enum(["booking", "link", "webhook", "form"]);

export const listActions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    const role = await assertMember(supabase, userId, data.workspaceId);
    const selectColumns =
      role === "owner" || role === "admin"
        ? "*"
        : [
            "id",
            "workspace_id",
            "kind",
            "label",
            "description",
            "url",
            "webhook_url",
            "fields",
            "trigger_phrases",
            "always_show",
            "priority",
            "enabled",
            "created_at",
            "updated_at",
          ].join(",");
    const isAdmin = role === "owner" || role === "admin";
    const client: any = isAdmin
      ? (await import("@/integrations/supabase/client.server")).supabaseAdmin
      : supabase;
    const { data: rows, error } = await client
      .from("widget_actions")
      .select(selectColumns)
      .eq("workspace_id", data.workspaceId)
      .order("priority", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) throw dbFail(error);
    return rows;

  });

export const upsertAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    id: z.string().uuid().optional(),
    workspaceId: z.string().uuid(),
    kind: actionKindEnum,
    label: z.string().min(1).max(80),
    description: z.string().max(300).nullable().optional(),
    url: z.string().url().max(500).nullable().optional(),
    webhook_url: z.string().url().max(500).nullable().optional(),
    webhook_secret: z.string().max(200).nullable().optional(),
    fields: z.array(z.object({
      name: z.string().min(1).max(60),
      label: z.string().min(1).max(80),
      type: z.enum(["text", "email", "tel", "textarea"]).default("text"),
      required: z.boolean().default(false),
    })).max(10).default([]),
    trigger_phrases: z.array(z.string().min(1).max(120)).max(20).default([]),
    always_show: z.boolean().default(false),
    priority: z.number().int().min(0).max(100).default(0),
    enabled: z.boolean().default(true),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertAdmin(supabase, userId, data.workspaceId, (context as any).claims);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const payload: any = {
      workspace_id: data.workspaceId,
      kind: data.kind,
      label: data.label,
      description: data.description || null,
      url: data.url || null,
      webhook_url: data.webhook_url || null,
      webhook_secret: data.webhook_secret || null,
      fields: data.fields,
      trigger_phrases: data.trigger_phrases,
      always_show: data.always_show,
      priority: data.priority,
      enabled: data.enabled,
    };
    if (data.id) {
      const { data: row, error } = await supabaseAdmin
        .from("widget_actions").update(payload)
        .eq("id", data.id).eq("workspace_id", data.workspaceId)
        .select().single();
      if (error) throw dbFail(error);
      return row;
    }
    const { data: row, error } = await supabaseAdmin
      .from("widget_actions").insert(payload).select().single();
    if (error) throw dbFail(error);
    return row;
  });


export const deleteAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertAdmin(supabase, userId, data.workspaceId, (context as any).claims);
    const { error } = await supabase.from("widget_actions").delete()
      .eq("id", data.id).eq("workspace_id", data.workspaceId);
    if (error) throw dbFail(error);
    return { ok: true };
  });

export const listActionEvents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid(), limit: z.number().min(1).max(500).default(100) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertMember(supabase, userId, data.workspaceId);
    const { data: rows, error } = await supabase
      .from("widget_action_events")
      .select("*, widget_actions(label, kind)")
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (error) throw dbFail(error);
    return rows;
  });

/* -------------------- ESCALATIONS -------------------- */

export const listEscalations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid(), limit: z.number().min(1).max(500).default(100) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertMember(supabase, userId, data.workspaceId);
    const { data: rows, error } = await supabase
      .from("escalation_alerts").select("*")
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (error) throw dbFail(error);
    return rows;
  });

export const resolveEscalation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), workspaceId: z.string().uuid(), resolved: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertAdmin(supabase, userId, data.workspaceId, (context as any).claims);
    const { error } = await supabase
      .from("escalation_alerts")
      .update({ resolved_at: data.resolved ? new Date().toISOString() : null })
      .eq("id", data.id).eq("workspace_id", data.workspaceId);
    if (error) throw dbFail(error);
    return { ok: true };
  });


/* -------------------- AGENTS (Multi-agent routing) -------------------- */

export const listAgents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertMember(supabase, userId, data.workspaceId);
    const { data: rows, error } = await supabase
      .from("agents").select("*")
      .eq("workspace_id", data.workspaceId)
      .order("is_default", { ascending: false })
      .order("priority", { ascending: false });
    if (error) throw dbFail(error);
    return rows;
  });

const AgentInput = z.object({
  id: z.string().uuid().optional(),
  workspaceId: z.string().uuid(),
  name: z.string().min(1).max(60),
  description: z.string().max(400).default(""),
  system_prompt: z.string().min(10).max(8000),
  tone: z.string().max(200).default("friendly"),
  trigger_keywords: z.array(z.string().min(1).max(40)).max(20).default([]),
  is_default: z.boolean().default(false),
  enabled: z.boolean().default(true),
  priority: z.number().int().min(0).max(1000).default(0),
});

export const upsertAgent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => AgentInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertAdmin(supabase, userId, data.workspaceId, (context as any).claims);
    // If is_default, unset any existing default first
    if (data.is_default) {
      await supabase.from("agents").update({ is_default: false })
        .eq("workspace_id", data.workspaceId);
    }
    const payload = {
      workspace_id: data.workspaceId,
      name: data.name,
      description: data.description,
      system_prompt: data.system_prompt,
      tone: data.tone,
      trigger_keywords: data.trigger_keywords,
      is_default: data.is_default,
      enabled: data.enabled,
      priority: data.priority,
    };
    if (data.id) {
      const { data: row, error } = await supabase.from("agents").update(payload)
        .eq("id", data.id).eq("workspace_id", data.workspaceId).select().single();
      if (error) throw dbFail(error);
      return row;
    }
    const { data: row, error } = await supabase.from("agents").insert(payload).select().single();
    if (error) throw dbFail(error);
    return row;
  });

export const deleteAgent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertAdmin(supabase, userId, data.workspaceId, (context as any).claims);
    const { error } = await supabase.from("agents").delete()
      .eq("id", data.id).eq("workspace_id", data.workspaceId);
    if (error) throw dbFail(error);
    return { ok: true };
  });

/* -------------------- ANSWER CACHE STATS -------------------- */

export const getAnswerCacheStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertMember(supabase, userId, data.workspaceId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await supabaseAdmin.rpc("answer_cache_stats", { _workspace_id: data.workspaceId });
    if (error) throw dbFail(error);
    const r = (rows as any[])?.[0] ?? { total_entries: 0, total_hits: 0, top_answers: [] };
    return r;
  });

export const clearAnswerCache = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertAdmin(supabase, userId, data.workspaceId, (context as any).claims);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("answer_cache").delete().eq("workspace_id", data.workspaceId);
    if (error) throw dbFail(error);
    return { ok: true };
  });
