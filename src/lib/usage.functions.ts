import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuthAccepted } from "@/integrations/supabase/require-acceptance";

export type WorkspaceUsage = {
  ai_used: number;
  ai_limit: number;
  documents_count: number;
  documents_limit: number;
  crawl_used: number;
  crawl_limit: number;
  domains_count: number;
  domains_limit: number;
  members_count: number;
  members_limit: number;
  period_start: string;
  resets_at: string;
  plan: string;
};

export const getWorkspaceUsage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuthAccepted])
  .inputValidator((input: { workspaceId: string }) => input)
  .handler(async ({ data, context }): Promise<WorkspaceUsage | null> => {
    const { data: rows, error } = await context.supabase.rpc(
      "get_workspace_usage" as never,
      { _workspace_id: data.workspaceId } as never,
    );
    if (error) throw new Error(error.message);
    const row = (rows as unknown as WorkspaceUsage[] | null)?.[0] ?? null;
    return row;
  });
