import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, getRequestIP } from "@tanstack/react-start/server";
import { requireSupabaseAuthActive } from "@/integrations/supabase/require-acceptance";

export type PendingDoc = {
  id: string;
  slug: string;
  version: number;
  title: string;
  route: string;
};

export const listPendingDocuments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuthActive])
  .handler(async ({ context }): Promise<PendingDoc[]> => {
    const { supabase } = context as any;
    const { data, error } = await supabase.rpc("list_pending_documents");
    if (error) {
      console.error("[legal] listPending failed:", error);
      throw new Error("Could not load required documents");
    }
    return (data ?? []) as PendingDoc[];
  });

export const listRequiredDocuments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuthActive])
  .handler(async ({ context }): Promise<PendingDoc[]> => {
    const { supabase } = context as any;
    const { data, error } = await supabase.rpc("list_required_documents");
    if (error) throw new Error("Could not load required documents");
    return (data ?? []) as PendingDoc[];
  });

export const acceptAllPendingDocuments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuthActive])
  .handler(async ({ context }): Promise<{ ok: true; inserted: number }> => {
    const { supabase } = context as any;
    let ip = "";
    let ua = "";
    try {
      ip = getRequestIP({ xForwardedFor: true }) ?? "";
      ua = getRequestHeader("user-agent") ?? "";
    } catch {
      // outside a request context — shouldn't happen for server fns
    }
    const { data, error } = await supabase.rpc("accept_all_pending_documents", {
      _ip: ip.slice(0, 64),
      _user_agent: ua.slice(0, 400),
    });
    if (error) {
      console.error("[legal] accept failed:", error);
      throw new Error("Could not record acceptance");
    }
    return { ok: true, inserted: (data as number) ?? 0 };
  });
