// Enterprise features: experiments, analytics, GDPR, clusters, usage limits.
// All handlers require legal-accepted auth. Workspace ownership is checked
// server-side via RLS + RPCs; client-supplied workspace_id is verified against
// workspace_members before any read/write.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuthAccepted } from "@/integrations/supabase/require-acceptance";

const wsIdSchema = z.object({ workspace_id: z.string().uuid() });

async function assertMember(supabase: any, userId: string, workspaceId: string, roles?: string[]) {
  const { data, error } = await supabase
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) throw new Error("Forbidden");
  if (roles && roles.length && !roles.includes(data.role)) throw new Error("Forbidden");
}

// ============ Role check ============
export const getMyWorkspaceRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuthAccepted])
  .inputValidator((d: unknown) => wsIdSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    const { data: row } = await supabase
      .from("workspace_members")
      .select("role")
      .eq("workspace_id", data.workspace_id)
      .eq("user_id", userId)
      .maybeSingle();
    return { role: (row?.role as string) ?? null };
  });

// ============ Analytics ============
export const getAnalyticsSummary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuthAccepted])
  .inputValidator((d: unknown) =>
    wsIdSchema.extend({ days: z.number().int().min(1).max(365).default(30) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertMember(supabase, userId, data.workspace_id, ["owner", "admin"]);
    const { data: rows, error } = await supabase.rpc("workspace_analytics_summary", {
      _workspace_id: data.workspace_id,
      _days: data.days,
    });
    if (error) { console.error("[enterprise]", error); throw new Error("Operation failed"); };
    return (rows as any[])?.[0] ?? null;
  });

// ============ Usage limits ============
export const getUsageLimits = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuthAccepted])
  .inputValidator((d: unknown) => wsIdSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertMember(supabase, userId, data.workspace_id);
    const [{ data: limits }, { data: counters }] = await Promise.all([
      supabase.from("workspace_usage_limits").select("*").eq("workspace_id", data.workspace_id).maybeSingle(),
      supabase
        .from("workspace_usage_counters")
        .select("*")
        .eq("workspace_id", data.workspace_id)
        .order("day", { ascending: false })
        .limit(30),
    ]);
    return { limits, counters: counters ?? [] };
  });

export const updateUsageLimits = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuthAccepted])
  .inputValidator((d: unknown) =>
    wsIdSchema
      .extend({
        daily_message_cap: z.number().int().min(10).max(1_000_000).optional(),
        daily_cost_cap_cents: z.number().int().min(10).max(10_000_000).optional(),
        monthly_cost_cap_cents: z.number().int().min(10).max(100_000_000).optional(),
        auto_suspend_on_abuse: z.boolean().optional(),
        suspended: z.boolean().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertMember(supabase, userId, data.workspace_id, ["owner", "admin"]);
    const { workspace_id, ...patch } = data;
    // Upsert (RLS enforces owner/admin on update; insert allowed via server role only,
    // so ensure a row exists via handle_new_user path; if missing, we insert defaults).
    const { data: existing } = await supabase
      .from("workspace_usage_limits")
      .select("workspace_id")
      .eq("workspace_id", workspace_id)
      .maybeSingle();
    if (!existing) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.from("workspace_usage_limits").insert({ workspace_id, ...patch });
    } else {
      const { error } = await supabase.from("workspace_usage_limits").update(patch).eq("workspace_id", workspace_id);
      if (error) { console.error("[enterprise]", error); throw new Error("Operation failed"); };
    }
    return { ok: true };
  });

// ============ Experiments (A/B testing) ============
export const listExperiments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuthAccepted])
  .inputValidator((d: unknown) => wsIdSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertMember(supabase, userId, data.workspace_id, ["owner", "admin"]);
    const { data: rows, error } = await supabase
      .from("experiments")
      .select("*")
      .eq("workspace_id", data.workspace_id)
      .order("created_at", { ascending: false });
    if (error) { console.error("[enterprise]", error); throw new Error("Operation failed"); };
    return rows ?? [];
  });

export const createExperiment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuthAccepted])
  .inputValidator((d: unknown) =>
    wsIdSchema
      .extend({
        name: z.string().trim().min(1).max(120),
        description: z.string().trim().max(1000).optional(),
        variant_a: z.record(z.any()).default({}),
        variant_b: z.record(z.any()).default({}),
        traffic_split: z.number().int().min(0).max(100).default(50),
        primary_metric: z.enum(["lead_capture", "engagement", "satisfaction", "conversion"]).default("lead_capture"),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertMember(supabase, userId, data.workspace_id, ["owner", "admin"]);
    const { data: row, error } = await supabase.from("experiments").insert(data).select().single();
    if (error) { console.error("[enterprise]", error); throw new Error("Operation failed"); };
    return row;
  });

export const updateExperimentStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuthAccepted])
  .inputValidator((d: unknown) =>
    z
      .object({
        experiment_id: z.string().uuid(),
        workspace_id: z.string().uuid(),
        status: z.enum(["draft", "running", "paused", "completed"]),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertMember(supabase, userId, data.workspace_id, ["owner", "admin"]);
    const patch: any = { status: data.status };
    if (data.status === "running") patch.started_at = new Date().toISOString();
    if (data.status === "completed") patch.ended_at = new Date().toISOString();
    const { error } = await supabase
      .from("experiments")
      .update(patch)
      .eq("id", data.experiment_id)
      .eq("workspace_id", data.workspace_id);
    if (error) { console.error("[enterprise]", error); throw new Error("Operation failed"); };
    return { ok: true };
  });

export const getExperimentStats = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuthAccepted])
  .inputValidator((d: unknown) => z.object({ experiment_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context as any;
    // RPC self-verifies workspace membership via EXISTS clause
    const { data: rows, error } = await supabase.rpc("experiment_stats", {
      _experiment_id: data.experiment_id,
    });
    if (error) { console.error("[enterprise]", error); throw new Error("Operation failed"); };
    return rows ?? [];
  });

// ============ Unanswered clusters ============
export const listClusters = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuthAccepted])
  .inputValidator((d: unknown) => wsIdSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertMember(supabase, userId, data.workspace_id, ["owner", "admin"]);
    const { data: rows, error } = await supabase.rpc("list_unanswered_clusters", {
      _workspace_id: data.workspace_id,
    });
    if (error) { console.error("[enterprise]", error); throw new Error("Operation failed"); };
    return rows ?? [];
  });

export const approveCluster = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuthAccepted])
  .inputValidator((d: unknown) =>
    z
      .object({
        cluster_id: z.string().uuid(),
        workspace_id: z.string().uuid(),
        edited_answer: z.string().trim().min(10).max(20_000).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertMember(supabase, userId, data.workspace_id, ["owner", "admin"]);
    const { data: cluster, error: cErr } = await supabase
      .from("unanswered_clusters")
      .select("*")
      .eq("id", data.cluster_id)
      .eq("workspace_id", data.workspace_id)
      .maybeSingle();
    if (cErr || !cluster) throw new Error("Cluster not found");
    const answer = data.edited_answer ?? cluster.draft_answer;
    if (!answer) throw new Error("No answer to publish");

    // Create a document + chunk with the approved Q/A so RAG can retrieve it
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const content = `Q: ${cluster.representative_question}\n\nA: ${answer}`;
    const { data: doc, error: dErr } = await supabaseAdmin
      .from("documents")
      .insert({
        workspace_id: data.workspace_id,
        file_name: `auto-improve: ${cluster.representative_question.slice(0, 60)}`,
        status: "ready",
        chunk_count: 1,
      })
      .select()
      .single();
    if (dErr) { console.error("[enterprise]", dErr); throw new Error("Operation failed"); };

    // Embed + store chunk
    try {
      const { embed } = await import("@/lib/rag");
      const apiKey = process.env.LOVABLE_API_KEY!;
      const [vec] = await embed([content], apiKey);
      await supabaseAdmin.from("document_chunks").insert({
        workspace_id: data.workspace_id,
        document_id: doc.id,
        content,
        embedding: vec as unknown as string,
        metadata: { source: "auto_improve", cluster_id: data.cluster_id, page: 1 },
      });
    } catch (e) {
      console.error("[approveCluster] embed failed", e);
    }

    await supabase
      .from("unanswered_clusters")
      .update({
        status: "approved",
        approved_document_id: doc.id,
        approved_by: userId,
        approved_at: new Date().toISOString(),
        draft_answer: answer,
      })
      .eq("id", data.cluster_id);

    return { ok: true, document_id: doc.id };
  });

export const rejectCluster = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuthAccepted])
  .inputValidator((d: unknown) =>
    z.object({ cluster_id: z.string().uuid(), workspace_id: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertMember(supabase, userId, data.workspace_id, ["owner", "admin"]);
    const { error } = await supabase
      .from("unanswered_clusters")
      .update({ status: "rejected" })
      .eq("id", data.cluster_id)
      .eq("workspace_id", data.workspace_id);
    if (error) { console.error("[enterprise]", error); throw new Error("Operation failed"); };
    return { ok: true };
  });

// ============ GDPR / Compliance ============
export const gdprExport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuthAccepted])
  .inputValidator((d: unknown) =>
    wsIdSchema.extend({ email: z.string().trim().email().max(320) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertMember(supabase, userId, data.workspace_id, ["owner", "admin"]);
    const { data: payload, error } = await supabase.rpc("gdpr_export_subject", {
      _workspace_id: data.workspace_id,
      _email: data.email,
    });
    if (error) { console.error("[enterprise]", error); throw new Error("Operation failed"); };
    await supabase.from("gdpr_requests").insert({
      workspace_id: data.workspace_id,
      requested_by: userId,
      request_type: "export",
      subject_identifier: data.email,
      status: "completed",
      result_summary: { record_counts: {
        leads: (payload?.leads ?? []).length,
        chats: (payload?.chats ?? []).length,
        escalations: (payload?.escalations ?? []).length,
      } },
      processed_at: new Date().toISOString(),
    });
    return payload;
  });

export const gdprDelete = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuthAccepted])
  .inputValidator((d: unknown) =>
    wsIdSchema.extend({ email: z.string().trim().email().max(320), confirm: z.literal("DELETE") }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertMember(supabase, userId, data.workspace_id, ["owner", "admin"]);
    const { data: deleted, error } = await supabase.rpc("gdpr_delete_subject", {
      _workspace_id: data.workspace_id,
      _email: data.email,
    });
    if (error) { console.error("[enterprise]", error); throw new Error("Operation failed"); };
    await supabase.from("gdpr_requests").insert({
      workspace_id: data.workspace_id,
      requested_by: userId,
      request_type: "delete",
      subject_identifier: data.email,
      status: "completed",
      result_summary: { deleted_leads: deleted ?? 0 },
      processed_at: new Date().toISOString(),
    });
    return { deleted: deleted ?? 0 };
  });

export const listGdprRequests = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuthAccepted])
  .inputValidator((d: unknown) => wsIdSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    await assertMember(supabase, userId, data.workspace_id, ["owner", "admin"]);
    const { data: rows, error } = await supabase
      .from("gdpr_requests")
      .select("*")
      .eq("workspace_id", data.workspace_id)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) { console.error("[enterprise]", error); throw new Error("Operation failed"); };
    return rows ?? [];
  });
