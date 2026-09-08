import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { isSafePublicUrl } from "@/lib/widget-guard.server";
import { chunkPages, embed, type PageText } from "@/lib/rag";

function getServiceClient() {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
function getUserClient(token: string) {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

type CrawlDoc = {
  markdown?: string;
  metadata?: { title?: string; sourceURL?: string; url?: string };
};

const MAX_LIMIT = 25;
const POLL_INTERVAL_MS = 2500;
const POLL_TIMEOUT_MS = 120_000;

async function startCrawl(url: string, limit: number, apiKey: string): Promise<string> {
  const res = await fetch("https://api.firecrawl.dev/v2/crawl", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      url,
      limit,
      scrapeOptions: { formats: ["markdown"], onlyMainContent: true },
    }),
  });
  if (!res.ok) throw new Error(`Firecrawl start failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
  const j: any = await res.json();
  const id = j?.id ?? j?.data?.id;
  if (!id) throw new Error("Firecrawl did not return a job id");
  return id;
}

async function pollCrawl(id: string, apiKey: string): Promise<CrawlDoc[]> {
  const start = Date.now();
  const collected: CrawlDoc[] = [];
  let next: string | null = `https://api.firecrawl.dev/v2/crawl/${id}`;
  while (Date.now() - start < POLL_TIMEOUT_MS) {
    const res: Response = await fetch(next!, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) throw new Error(`Crawl poll failed: ${res.status}`);
    const j: any = await res.json();
    const data: CrawlDoc[] = Array.isArray(j?.data) ? j.data : [];
    for (const d of data) collected.push(d);
    const status = j?.status;
    if (status === "completed") return collected;
    if (status === "failed" || status === "cancelled") {
      throw new Error(`Crawl ${status}: ${j?.error ?? "unknown error"}`);
    }
    next = j?.next ?? `https://api.firecrawl.dev/v2/crawl/${id}`;
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
  }
  throw new Error("Crawl timeout — try a smaller limit");
}

function textToPages(raw: string): PageText[] {
  const PAGE = 3000;
  const pages: PageText[] = [];
  let i = 0, p = 1;
  while (i < raw.length) {
    pages.push({ page: p++, text: raw.slice(i, i + PAGE) });
    i += PAGE;
  }
  return pages;
}

export const Route = createFileRoute("/api/ingest-crawl")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const apiKey = process.env.LOVABLE_API_KEY;
        const firecrawlKey = process.env.FIRECRAWL_API_KEY;
        if (!apiKey) return new Response("Missing LOVABLE_API_KEY", { status: 500 });
        if (!firecrawlKey) {
          return new Response("Website crawler needs the Firecrawl connector. Connect it under Integrations.", { status: 501 });
        }

        const authHeader = request.headers.get("authorization");
        if (!authHeader?.startsWith("Bearer ")) return new Response("Unauthorized", { status: 401 });
        const token = authHeader.slice(7);

        const body = await request.json().catch(() => null) as {
          url?: string;
          workspace_id?: string;
          limit?: number;
        } | null;
        const url = body?.url?.trim();
        const workspaceId = body?.workspace_id;
        const limit = Math.min(Math.max(body?.limit ?? 10, 1), MAX_LIMIT);
        if (!url || !workspaceId) return new Response("Missing url or workspace_id", { status: 400 });
        try { new URL(url); } catch { return new Response("Invalid URL", { status: 400 }); }
        if (!isSafePublicUrl(url)) return new Response("URL not allowed (private/loopback/non-http blocked)", { status: 400 });

        const userClient = getUserClient(token);
        const { data: membership } = await userClient
          .from("workspace_members").select("id").eq("workspace_id", workspaceId).maybeSingle();
        if (!membership) return new Response("Forbidden", { status: 403 });

        const admin = getServiceClient();

        // Plan caps: docs_lifetime + crawl_urls_monthly (up to `limit` pages)
        const { data: docCap } = await admin.rpc("check_documents_cap", { _workspace_id: workspaceId } as any);
        const dc = (docCap as any[])?.[0];
        if (dc && dc.allowed === false) {
          return Response.json({ error: "plan_cap", reason: "documents_cap", count: dc.count, limit: dc.limit }, { status: 402 });
        }
        const { data: crawlCap } = await admin.rpc("consume_crawl_credit", { _workspace_id: workspaceId, _amount: limit } as any);
        const cc = (crawlCap as any[])?.[0];
        if (cc && cc.allowed === false) {
          return Response.json({ error: "plan_cap", reason: "crawl_monthly_cap", used: cc.used, limit: cc.limit, resets_at: cc.resets_at }, { status: 402 });
        }

        // Parent doc to hold aggregate crawl status.
        const { data: parent, error: pErr } = await admin
          .from("documents")
          .insert({ workspace_id: workspaceId, file_name: `Crawl: ${url}`, status: "extracting" })
          .select().single();

        if (pErr || !parent) {
          console.error("[api/ingest-crawl] insert failed", pErr);
          return Response.json({ error: "Failed to create document" }, { status: 500 });
        }

        try {
          const jobId = await startCrawl(url, limit, firecrawlKey);
          await admin.from("documents").update({ status: "vectorizing", error: `job:${jobId}` }).eq("id", parent.id);

          const docs = await pollCrawl(jobId, firecrawlKey);
          const kept = docs.filter((d) => (d.markdown ?? "").trim().length > 40).slice(0, limit);
          if (kept.length === 0) throw new Error("Crawl returned no readable content");

          let totalChunks = 0;
          let totalPages = 0;

          for (const d of kept) {
            const pageUrl = d.metadata?.sourceURL ?? d.metadata?.url ?? url;
            const title = d.metadata?.title ?? pageUrl;
            const { data: child } = await admin
              .from("documents")
              .insert({
                workspace_id: workspaceId,
                file_name: `${title} — ${pageUrl}`,
                status: "vectorizing",
              })
              .select().single();
            if (!child) continue;

            try {
              const pages = textToPages(d.markdown ?? "");
              const chunks = chunkPages(pages);
              if (chunks.length === 0) {
                await admin.from("documents").update({ status: "error", error: "empty" }).eq("id", child.id);
                continue;
              }
              const BATCH = 64;
              for (let i = 0; i < chunks.length; i += BATCH) {
                const batch = chunks.slice(i, i + BATCH);
                const vectors = await embed(batch.map((c) => c.content), apiKey);
                const rows = batch.map((c, j) => ({
                  workspace_id: workspaceId,
                  document_id: child.id,
                  content: c.content,
                  metadata: { page: c.page, source_url: pageUrl, crawl_parent: parent.id },
                  embedding: vectors[j] as unknown as string,
                }));
                const { error: chErr } = await admin.from("document_chunks").insert(rows);
                if (chErr) throw chErr;
              }
              await admin.from("documents").update({
                status: "ready",
                page_count: pages.length,
                chunk_count: chunks.length,
              }).eq("id", child.id);
              totalChunks += chunks.length;
              totalPages += pages.length;
            } catch (childErr) {
              const msg = childErr instanceof Error ? childErr.message : String(childErr);
              await admin.from("documents").update({ status: "error", error: msg }).eq("id", child.id);
            }
          }

          await admin.from("documents").update({
            status: "ready",
            page_count: kept.length,
            chunk_count: totalChunks,
            error: null,
          }).eq("id", parent.id);

          return Response.json({
            id: parent.id,
            pages_crawled: kept.length,
            total_pages: totalPages,
            total_chunks: totalChunks,
          });
        } catch (err) {
          console.error("[api/ingest-crawl] crawl failed", err);
          await admin.from("documents").update({ status: "error", error: "Crawl failed" }).eq("id", parent.id);
          return Response.json({ id: parent.id, error: "Crawl processing failed" }, { status: 500 });
        }
      },
    },
  },
});
