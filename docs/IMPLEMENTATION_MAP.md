# DocuMind Implementation Map

| Concern | Evidence |
| --- | --- |
| Chunking + embedding model selection | `src/lib/rag.ts` |
| PDF/DOCX/CSV/text ingestion | `src/routes/api/ingest.ts` |
| URL ingestion | `src/routes/api/ingest-url.ts` |
| Crawl ingestion | `src/routes/api/ingest-crawl.ts` |
| Public RAG chat | `src/routes/api/public/widget-chat.ts` |
| Origin / SSRF / outbound guards | `src/lib/widget-guard.server.ts` |
| Workspace membership / settings | `src/lib/workspace.functions.ts` |
| Auth middleware | `src/integrations/supabase/auth-middleware.ts` |
| MFA | `src/lib/mfa.functions.ts`, `src/lib/mfa-guard.ts` |
| Citation rendering | `src/components/documind/Citation.tsx`, `src/components/documind/MessageContent.tsx` |
| Escalation / public widget APIs | `src/routes/api/public/` |
| Data export / deletion | `src/lib/data-deletion.functions.ts`, `src/lib/enterprise.functions.ts` |
| Database schema / RLS / retrieval RPCs | `supabase/migrations/` |
| Generated DB types | `src/integrations/supabase/types.ts` |
