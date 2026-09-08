// Auto-Improve Loop cron endpoint.
// Runs weekly via pg_cron. Groups recent unanswered questions per workspace
// into clusters (by cosine similarity), generates a draft answer with the
// existing RAG pipeline, and marks each cluster as `draft_ready` for the
// owner to approve in the dashboard.
//
// Security:
//   - Public route (bypasses auth) but requires the Supabase anon key in the
//     `apikey` header to match. This is the standard pg_cron pattern.
//   - No PII returned; only aggregate cluster info.
//   - Uses supabaseAdmin (loaded inside handler) for cross-workspace scan;
//     never exposes cross-workspace data in the response.
import { createFileRoute } from "@tanstack/react-router";
import { CHAT_MODEL, embed } from "@/lib/rag";

const CORS = { "Content-Type": "application/json" };

function cosine(a: number[], b: number[]): number {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) + 1e-9);
}

function parseVec(s: string | null): number[] | null {
  if (!s) return null;
  try {
    if (s.startsWith("[")) return JSON.parse(s);
    return s.slice(1, -1).split(",").map(Number);
  } catch { return null; }
}

async function draftAnswer(apiKey: string, question: string, contextBlocks: string[]): Promise<string | null> {
  try {
    const r = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({
        model: CHAT_MODEL,
        messages: [
          { role: "system", content: "You are a documentation writer. Draft a concise, accurate answer to the user's question using ONLY the provided context. If context is insufficient, say so briefly. 2-4 short paragraphs max." },
          { role: "user", content: `Question: ${question}\n\nContext:\n${contextBlocks.join("\n---\n") || "(no context found)"}` },
        ],
      }),
    });
    if (!r.ok) return null;
    const j = await r.json();
    return j.choices?.[0]?.message?.content ?? null;
  } catch { return null; }
}

export const Route = createFileRoute("/api/public/cron/cluster-unanswered")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        // Defense in depth: require BOTH the project apikey AND a private
        // x-cron-secret. The apikey alone is not a secret (it ships to browsers),
        // so an attacker with the anon key could otherwise trigger LLM spend.
        const apikey = request.headers.get("apikey");
        const expectedKey = process.env.SUPABASE_PUBLISHABLE_KEY;
        const cronSecret = request.headers.get("x-cron-secret") ?? "";
        const expectedSecret = process.env.CRON_SECRET ?? "";
        const timingSafeEqual = (a: string, b: string) => {
          if (a.length !== b.length) return false;
          let diff = 0;
          for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
          return diff === 0;
        };
        const apikeyOk = !!apikey && !!expectedKey && timingSafeEqual(apikey, expectedKey);
        const secretOk = !!expectedSecret && timingSafeEqual(cronSecret, expectedSecret);
        if (!apikeyOk || !secretOk) {
          return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: CORS });
        }
        const lovableKey = process.env.LOVABLE_API_KEY;
        if (!lovableKey) {
          return new Response(JSON.stringify({ error: "missing_api_key" }), { status: 500, headers: CORS });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        // Pull last 7d of unanswered questions across all workspaces
        const since = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
        const { data: unanswered } = await supabaseAdmin
          .from("visitor_chats")
          .select("id, workspace_id, visitor_message, created_at")
          .eq("was_unanswered", true)
          .gte("created_at", since)
          .limit(2000);

        if (!unanswered?.length) {
          return new Response(JSON.stringify({ ok: true, processed: 0 }), { headers: CORS });
        }

        // Group by workspace
        const byWs = new Map<string, typeof unanswered>();
        for (const q of unanswered) {
          if (!byWs.has(q.workspace_id)) byWs.set(q.workspace_id, []);
          byWs.get(q.workspace_id)!.push(q);
        }

        let clustersCreated = 0;
        const CLUSTER_THRESHOLD = 0.82;

        for (const [wsId, rows] of byWs.entries()) {
          const texts = rows.map((r) => (r.visitor_message ?? "").slice(0, 500)).filter(Boolean);
          if (texts.length < 2) continue;
          let vectors: number[][] = [];
          try { vectors = await embed(texts, lovableKey) as unknown as number[][]; } catch { continue; }

          // Greedy clustering
          const clusters: { rep: string; samples: string[]; vec: number[] }[] = [];
          for (let i = 0; i < texts.length; i++) {
            const v = vectors[i];
            if (!v) continue;
            let matched = false;
            for (const c of clusters) {
              if (cosine(v, c.vec) >= CLUSTER_THRESHOLD) {
                c.samples.push(texts[i]);
                matched = true;
                break;
              }
            }
            if (!matched) clusters.push({ rep: texts[i], samples: [texts[i]], vec: v });
          }

          // Persist only clusters with ≥2 members and not already existing
          for (const c of clusters.filter((x) => x.samples.length >= 2)) {
            const { data: existing } = await supabaseAdmin
              .from("unanswered_clusters")
              .select("id")
              .eq("workspace_id", wsId)
              .eq("representative_question", c.rep)
              .maybeSingle();
            if (existing) continue;

            // Draft an answer using existing RAG matches
            const [qVec] = await embed([c.rep], lovableKey);
            const { data: matches } = await supabaseAdmin.rpc("match_document_chunks", {
              _workspace_id: wsId,
              query_embedding: qVec as unknown as string,
              match_count: 4,
            });
            const contextBlocks = (matches as any[] ?? []).map((m) => (m.content ?? "").slice(0, 800));
            const draft = await draftAnswer(lovableKey, c.rep, contextBlocks);

            await supabaseAdmin.from("unanswered_clusters").insert({
              workspace_id: wsId,
              representative_question: c.rep.slice(0, 500),
              question_count: c.samples.length,
              sample_questions: c.samples.slice(0, 10),
              draft_answer: draft,
              draft_sources: (matches as any[] ?? []).map((m) => ({ document_id: m.document_id, file_name: m.file_name })),
              status: draft ? "draft_ready" : "pending",
            });
            clustersCreated++;
          }
        }

        return new Response(JSON.stringify({ ok: true, clusters_created: clustersCreated, workspaces_scanned: byWs.size }), { headers: CORS });
      },
    },
  },
});
