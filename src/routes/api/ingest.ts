import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { extractText, getDocumentProxy } from "unpdf";
import mammoth from "mammoth";
import { chunkPages, embed, type PageText } from "@/lib/rag";
import { scanFileWithVirusTotal } from "@/lib/virustotal.server";
import { reportServerError } from "@/lib/sentry.server";

function getServiceClient() {
  const url = process.env.SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function getUserClient(token: string) {
  const url = process.env.SUPABASE_URL!;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY!;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

type Kind = "pdf" | "docx" | "text" | "csv";

function detectKind(file: File): Kind | null {
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf") || file.type === "application/pdf") return "pdf";
  if (name.endsWith(".docx") || file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") return "docx";
  if (name.endsWith(".csv") || file.type === "text/csv") return "csv";
  if (name.endsWith(".txt") || name.endsWith(".md") || name.endsWith(".markdown") || file.type.startsWith("text/")) return "text";
  return null;
}

// Server-side magic-byte check — client MIME/extension are not trusted.
// Rejects executables (ELF, Mach-O, PE, scripts) disguised as documents.
function verifyMagicBytes(kind: Kind, buf: Uint8Array): boolean {
  if (buf.length < 4) return false;
  // Block obvious executables regardless of claimed kind
  const isELF = buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46;
  const isPE = buf[0] === 0x4d && buf[1] === 0x5a; // MZ
  const isMachO =
    (buf[0] === 0xfe && buf[1] === 0xed && buf[2] === 0xfa) ||
    (buf[0] === 0xcf && buf[1] === 0xfa && buf[2] === 0xed && buf[3] === 0xfe);
  const isShebang = buf[0] === 0x23 && buf[1] === 0x21; // #!
  if (isELF || isPE || isMachO || isShebang) return false;

  if (kind === "pdf") {
    // %PDF-
    if (!(buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46)) return false;
    // Reject PDFs containing embedded JavaScript, launch actions, or embedded files
    // — these are common attack vectors (CVE-2018-4993 etc.).
    // Stream-scan the WHOLE buffer in 1MB windows with a small overlap so a
    // token straddling a window boundary is still caught. Previous version
    // only inspected the first 2MB, letting malicious payloads hide past that.
    const WINDOW = 1_048_576;
    const OVERLAP = 32;
    const dec = new TextDecoder("latin1");
    const badRe = /\/JavaScript\b|\/JS\b|\/Launch\b|\/EmbeddedFile\b/;
    for (let off = 0; off < buf.length; off += WINDOW) {
      const end = Math.min(buf.length, off + WINDOW + OVERLAP);
      const slice = dec.decode(buf.subarray(off, end));
      if (badRe.test(slice)) return false;
    }
    return true;
  }
  if (kind === "docx") {
    // ZIP header (PK\x03\x04)
    if (!(buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04)) return false;
    // ZIP-bomb heuristic: DOCX < 20MB compressed shouldn't legitimately unpack
    // to > 200MB. mammoth extracts to string; a huge ratio means abuse.
    // We can't cheaply read the ZIP central directory here without a lib,
    // so we rely on the 20MB input cap + downstream extract timeout.
    // Also reject macro-enabled variants that snuck through the extension filter.
    const head = new TextDecoder("latin1").decode(buf.subarray(0, Math.min(buf.length, 4096)));
    if (/vbaProject\.bin/i.test(head)) return false;
    return true;
  }
  // text/csv: ensure it's decodable UTF-8-ish and mostly printable
  if (kind === "text" || kind === "csv") {
    let printable = 0;
    const sample = buf.subarray(0, Math.min(buf.length, 512));
    for (const b of sample) {
      if (b === 0x09 || b === 0x0a || b === 0x0d || (b >= 0x20 && b < 0x7f) || b >= 0x80) printable++;
    }
    return printable / sample.length > 0.85;
  }
  return false;
}


// Parse CSV into row-wise text with header context — each row becomes a
// readable "Field: value" block so the chunker keeps semantic meaning.
function csvToText(raw: string): string {
  const lines = raw.replace(/\r/g, "").split("\n").filter((l) => l.trim().length > 0);
  if (lines.length === 0) return "";
  // Simple CSV split — supports quoted values.
  const splitRow = (line: string): string[] => {
    const out: string[] = [];
    let cur = "";
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"') {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
        else inQ = !inQ;
      } else if (c === "," && !inQ) { out.push(cur); cur = ""; }
      else cur += c;
    }
    out.push(cur);
    return out.map((s) => s.trim());
  };
  const headers = splitRow(lines[0]);
  const blocks: string[] = [];
  for (let r = 1; r < lines.length; r++) {
    const cells = splitRow(lines[r]);
    const parts: string[] = [];
    for (let i = 0; i < headers.length; i++) {
      const v = cells[i] ?? "";
      if (v) parts.push(`${headers[i]}: ${v}`);
    }
    if (parts.length) blocks.push(`Row ${r}\n${parts.join("\n")}`);
  }
  return blocks.join("\n\n");
}


// Split a long text into synthetic "pages" of ~3000 chars so the shared
// chunker can attach a plausible page number.
function textToPages(raw: string): PageText[] {
  const clean = raw.replace(/\r/g, "").trim();
  if (!clean) return [];
  const PAGE = 3000;
  const pages: PageText[] = [];
  let i = 0, p = 1;
  while (i < clean.length) {
    pages.push({ page: p++, text: clean.slice(i, i + PAGE) });
    i += PAGE;
  }
  return pages;
}

export const Route = createFileRoute("/api/ingest")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const apiKey = process.env.LOVABLE_API_KEY;
        if (!apiKey) return new Response("Missing LOVABLE_API_KEY", { status: 500 });

        const authHeader = request.headers.get("authorization");
        if (!authHeader?.startsWith("Bearer ")) return new Response("Unauthorized", { status: 401 });
        const token = authHeader.slice(7);

        const form = await request.formData();
        const file = form.get("file");
        const workspaceId = form.get("workspace_id");
        if (!(file instanceof File)) return new Response("No file", { status: 400 });
        if (typeof workspaceId !== "string") return new Response("Missing workspace_id", { status: 400 });

        const kind = detectKind(file);
        if (!kind) return new Response("Unsupported file type. Use PDF, DOCX, CSV, TXT, or MD.", { status: 400 });
        const MAX_BYTES = 20 * 1024 * 1024; // 20MB
        if (file.size > MAX_BYTES) return new Response("File exceeds 20MB limit", { status: 413 });

        // Verify workspace membership via RLS.
        const userClient = getUserClient(token);
        const { data: membership, error: mErr } = await userClient
          .from("workspace_members")
          .select("id")
          .eq("workspace_id", workspaceId)
          .maybeSingle();
        if (mErr || !membership) return new Response("Forbidden", { status: 403 });

        const admin = getServiceClient();

        // Plan cap: documents_lifetime
        const { data: capRows } = await admin.rpc("check_documents_cap", {
          _workspace_id: workspaceId,
        } as any);
        const cap = (capRows as any[])?.[0];
        if (cap && cap.allowed === false) {
          return Response.json(
            { error: "plan_cap", reason: "documents_cap", count: cap.count, limit: cap.limit },
            { status: 402 },
          );
        }


        const { data: doc, error: insertErr } = await admin
          .from("documents")
          .insert({ workspace_id: workspaceId, file_name: file.name, status: "extracting" })
          .select()
          .single();
        if (insertErr || !doc) {
          console.error("[api/ingest] document insert failed", insertErr);
          return Response.json({ error: "Failed to create document" }, { status: 500 });
        }

        try {
          const buf = new Uint8Array(await file.arrayBuffer());
          if (!verifyMagicBytes(kind, buf)) {
            await admin.from("documents").update({ status: "error", error: "File content does not match its extension" }).eq("id", doc.id);
            return new Response("File content does not match its declared type", { status: 400 });
          }

          // VirusTotal reputation check (fails open if not configured / API down).
          const vt = await scanFileWithVirusTotal(buf);
          if (!vt.ok) {
            await admin.from("documents").update({ status: "error", error: vt.reason }).eq("id", doc.id);
            return new Response(vt.reason, { status: 400 });
          }

          let pages: PageText[] = [];
          let totalPages = 1;

          if (kind === "pdf") {
            const pdf = await getDocumentProxy(buf);
            const { totalPages: tp, text } = await extractText(pdf, { mergePages: false });
            totalPages = tp;
            pages = (text as string[]).map((t, i) => ({ page: i + 1, text: t ?? "" }));
          } else if (kind === "docx") {
            const result = await mammoth.extractRawText({ buffer: Buffer.from(buf) });
            pages = textToPages(result.value);
            totalPages = pages.length;
          } else if (kind === "csv") {
            const raw = new TextDecoder("utf-8").decode(buf);
            pages = textToPages(csvToText(raw));
            totalPages = pages.length;
          } else {
            const raw = new TextDecoder("utf-8").decode(buf);
            pages = textToPages(raw);
            totalPages = pages.length;
          }

          await admin.from("documents").update({ status: "vectorizing", page_count: totalPages }).eq("id", doc.id);

          const chunks = chunkPages(pages);
          if (chunks.length === 0) throw new Error("No text extracted");

          const BATCH = 64;
          for (let i = 0; i < chunks.length; i += BATCH) {
            const batch = chunks.slice(i, i + BATCH);
            const vectors = await embed(batch.map((c) => c.content), apiKey);
            const rows = batch.map((c, j) => ({
              workspace_id: workspaceId,
              document_id: doc.id,
              content: c.content,
              metadata: { page: c.page },
              embedding: vectors[j] as unknown as string,
            }));
            const { error: chErr } = await admin.from("document_chunks").insert(rows);
            if (chErr) throw chErr;
          }

          await admin.from("documents").update({ status: "ready", chunk_count: chunks.length }).eq("id", doc.id);
          return Response.json({ id: doc.id, chunks: chunks.length, pages: totalPages });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          console.error("[api/ingest] processing failed", err);
          await admin.from("documents").update({ status: "error", error: msg }).eq("id", doc.id);
          await reportServerError(err, {
            route: "POST /api/ingest",
            workspaceId,
            tags: { kind, file_size: String(file.size) },
          });
          // Never return raw exception text to the client — it can leak
          // library internals or file paths. Full detail is in Sentry + logs.
          return Response.json({ id: doc.id, error: "Document processing failed" }, { status: 500 });
        }
      },
    },
  },
});
