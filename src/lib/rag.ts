// Shared chunking + embedding helpers (used server-side).

const CHARS_PER_TOKEN = 4; // rough heuristic
const CHUNK_TOKENS = 800;
const OVERLAP_TOKENS = 150;
const CHUNK_CHARS = CHUNK_TOKENS * CHARS_PER_TOKEN; // ~3200
const OVERLAP_CHARS = OVERLAP_TOKENS * CHARS_PER_TOKEN; // ~600

export type PageText = { page: number; text: string };
export type Chunk = { content: string; page: number };

/** Semantic-ish chunker: paragraph aware, ~800 tokens with 150 overlap.
 *  Attaches the page number of the *starting* location of each chunk. */
export function chunkPages(pages: PageText[]): Chunk[] {
  // Build one long string with page markers so we can trace chunks back to pages.
  const stream: { char: string; page: number }[] = [];
  for (const p of pages) {
    const clean = p.text.replace(/\r/g, "").replace(/[ \t]+/g, " ").trim();
    if (!clean) continue;
    for (const c of clean) stream.push({ char: c, page: p.page });
    stream.push({ char: "\n\n", page: p.page } as any);
  }
  if (stream.length === 0) return [];

  const chunks: Chunk[] = [];
  let start = 0;
  while (start < stream.length) {
    const end = Math.min(start + CHUNK_CHARS, stream.length);
    // Try to end at a paragraph/sentence boundary within the last ~500 chars.
    let cut = end;
    const searchFrom = Math.max(start + CHUNK_CHARS - 500, start + 1);
    for (let i = end - 1; i >= searchFrom; i--) {
      const ch = stream[i]?.char ?? "";
      if (ch === "\n\n" || ch === ". " || ch === ".\n") {
        cut = i + 1;
        break;
      }
    }
    const slice = stream.slice(start, cut);
    const content = slice.map((s) => s.char).join("").trim();
    if (content.length > 40) {
      chunks.push({ content, page: slice[0]?.page ?? 1 });
    }
    if (cut >= stream.length) break;
    // Keep overlap while still guaranteeing forward progress.
    start = Math.max(cut - OVERLAP_CHARS, start + 1);
  }
  return chunks;
}

export const EMBEDDING_MODEL = "openai/text-embedding-3-small"; // 1536 dims
export const CHAT_MODEL = "google/gemini-2.5-flash";

export async function embed(texts: string[], apiKey: string, timeoutMs = 30000): Promise<number[][]> {
  const res = await fetch("https://ai.gateway.lovable.dev/v1/embeddings", {
    method: "POST",
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model: EMBEDDING_MODEL, input: texts }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Embedding failed (${res.status}): ${body}`);
  }
  const json = (await res.json()) as { data: { embedding: number[]; index: number }[] };
  const out: number[][] = new Array(texts.length);
  for (const d of json.data) out[d.index] = d.embedding;
  return out;
}
