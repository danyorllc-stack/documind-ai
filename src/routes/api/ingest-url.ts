import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { isSafePublicUrl } from "@/lib/widget-guard.server";
import { chunkPages, embed, type PageText } from "@/lib/rag";
import { reportServerError } from "@/lib/sentry.server";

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

/** Strip HTML down to readable text. Removes script/style/nav/footer noise. */
function htmlToText(html: string): { title: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].trim() : "";
  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<(nav|footer|header|aside)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|section|article|li|h[1-6])>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { title, text: cleaned };
}

async function fetchPage(url: string): Promise<{ title: string; text: string }> {
  const firecrawlKey = process.env.FIRECRAWL_API_KEY;
  if (firecrawlKey) {
    try {
      const res = await fetch("https://api.firecrawl.dev/v2/scrape", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${firecrawlKey}` },
        body: JSON.stringify({ url, formats: ["markdown"], onlyMainContent: true }),
      });
      if (res.ok) {
        const j: any = await res.json();
        const md = j?.data?.markdown ?? j?.markdown;
        const title = j?.data?.metadata?.title ?? j?.metadata?.title ?? url;
        if (md && typeof md === "string" && md.trim()) return { title, text: md };
      }
    } catch { /* fall through to native fetch */ }
  }
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; LovableRAGBot/1.0)" },
    redirect: "manual",
    signal: AbortSignal.timeout(15000),
  });
  if (res.status >= 300 && res.status < 400) throw new Error("Redirects not followed for safety");
  if (!res.ok) throw new Error(`Fetch ${url} failed: ${res.status}`);
  const buf = await res.arrayBuffer();
  if (buf.byteLength > 5 * 1024 * 1024) throw new Error("Response exceeds 5MB");
  const html = new TextDecoder().decode(buf);
  const parsed = htmlToText(html);
  if (!parsed.text || parsed.text.length < 40) throw new Error("No readable text found on page");
  return { title: parsed.title || url, text: parsed.text };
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

export const Route = createFileRoute("/api/ingest-url")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const apiKey = process.env.LOVABLE_API_KEY;
        if (!apiKey) return new Response("Missing LOVABLE_API_KEY", { status: 500 });

        const authHeader = request.headers.get("authorization");
        if (!authHeader?.startsWith("Bearer ")) return new Response("Unauthorized", { status: 401 });
        const token = authHeader.slice(7);

        const body = await request.json().catch(() => null) as { url?: string; workspace_id?: string } | null;
        const url = body?.url?.trim();
        const workspaceId = body?.workspace_id;
        if (!url || !workspaceId) return new Response("Missing url or workspace_id", { status: 400 });
        try { new URL(url); } catch { return new Response("Invalid URL", { status: 400 }); }
        if (!isSafePublicUrl(url)) return new Response("URL not allowed (private/loopback/non-http blocked)", { status: 400 });

        const userClient = getUserClient(token);
        const { data: membership } = await userClient
          .from("workspace_members").select("id").eq("workspace_id", workspaceId).maybeSingle();
        if (!membership) return new Response("Forbidden", { status: 403 });

        const admin = getServiceClient();

        // Plan caps: documents_lifetime + crawl_urls_monthly (1 URL)
        const { data: docCap } = await admin.rpc("check_documents_cap", { _workspace_id: workspaceId } as any);
        const dc = (docCap as any[])?.[0];
        if (dc && dc.allowed === false) {
          return Response.json({ error: "plan_cap", reason: "documents_cap", count: dc.count, limit: dc.limit }, { status: 402 });
        }
        const { data: crawlCap } = await admin.rpc("consume_crawl_credit", { _workspace_id: workspaceId, _amount: 1 } as any);
        const cc = (crawlCap as any[])?.[0];
        if (cc && cc.allowed === false) {
          return Response.json({ error: "plan_cap", reason: "crawl_monthly_cap", used: cc.used, limit: cc.limit, resets_at: cc.resets_at }, { status: 402 });
        }

        const { data: doc, error: insertErr } = await admin
          .from("documents")
          .insert({ workspace_id: workspaceId, file_name: url, status: "extracting" })
          .select().single();

        if (insertErr || !doc) {
          console.error("[api/ingest-url] document insert failed", insertErr);
          return Response.json({ error: "Failed to create document" }, { status: 500 });
        }

        try {
          const { title, text } = await fetchPage(url);
          if (title && title !== url) {
            await admin.from("documents").update({ file_name: `${title} — ${url}` }).eq("id", doc.id);
          }
          const pages = textToPages(text);
          await admin.from("documents").update({ status: "vectorizing", page_count: pages.length }).eq("id", doc.id);

          const chunks = chunkPages(pages);
          if (chunks.length === 0) throw new Error("No text extracted");

          const BATCH = 64;
          for (let i = 0; i < chunks.length; i += BATCH) {
            const batch = chunks.slice(i, i + BATCH);
            const vectors = await embed(batch.map((c) => c.content), apiKey);
            const rows = batch.map((c, j) => ({
              workspace_id: workspaceId, document_id: doc.id,
              content: c.content, metadata: { page: c.page, source_url: url },
              embedding: vectors[j] as unknown as string,
            }));
            const { error: chErr } = await admin.from("document_chunks").insert(rows);
            if (chErr) throw chErr;
          }

          await admin.from("documents").update({ status: "ready", chunk_count: chunks.length }).eq("id", doc.id);
          return Response.json({ id: doc.id, chunks: chunks.length, pages: pages.length });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          console.error("[api/ingest-url] processing failed", err);
          await admin.from("documents").update({ status: "error", error: msg }).eq("id", doc.id);
          await reportServerError(err, {
            route: "POST /api/ingest-url",
            workspaceId,
            tags: { source: "url" },
          });
          // Sanitised message to the client. Full detail in Sentry + logs.
          return Response.json({ id: doc.id, error: "URL processing failed" }, { status: 500 });
        }
      },
    },
  },
});
