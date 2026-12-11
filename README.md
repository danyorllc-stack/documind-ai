# DocuMind AI — RAG Knowledge System

**Independent multi-tenant RAG / document-intelligence build.**  
DocuMind explores document ingestion, chunking, embeddings, retrieval, source-grounded generation, citations, workspace isolation, and an embeddable knowledge assistant.

> **Status:** Independent technical/product build. Not a client deployment.  
> **Live demo:** https://trydocumind.dev
> **Primary stack:** TypeScript, React, TanStack Start, Supabase/Postgres + pgvector-style retrieval RPCs, direct AI gateway APIs, Zod, Cloudflare Turnstile.

Source code is not public. This repository is a public review copy, not the real source code and not an exact deployment snapshot.

## What this repository demonstrates

- PDF, DOCX, CSV, TXT/Markdown ingestion.
- URL / crawl ingestion paths.
- Paragraph-aware chunking with overlap and page provenance.
- Embedding generation and vector retrieval.
- Source-grounded answer generation with page/file citations.
- Multi-tenant workspaces with row-level security and membership checks.
- Embeddable widgets with origin controls, rate limits, signed tokens, SSRF protections, and outbound-webhook guards.
- Authentication, optional MFA, recovery codes, role checks, and audit logging.
- Usage tracking, answer caching, feedback / unanswered-question telemetry, escalation workflows, and data-export / erasure tooling.

This repository uses a **custom TypeScript RAG pipeline**. The current source does not depend on LangChain or LangGraph.

## RAG architecture

```mermaid
flowchart LR
    U[Documents / URLs] --> I[Ingestion routes]
    I --> P[Parse + normalize]
    P --> C[Chunk with overlap + page provenance]
    C --> E[Embeddings]
    E --> V[(Postgres / vector chunks)]

    Q[Visitor question] --> G[Widget security + rate limits]
    G --> QE[Question embedding]
    QE --> R[Vector / similarity retrieval]
    V --> R
    R --> F[Prompt-injection fencing + context assembly]
    F --> L[LLM generation]
    L --> CI[Citation mapping]
    CI --> A[Streaming answer + sources]

    A --> T[Feedback / unanswered / usage telemetry]
```

## Implementation map

| Area | Key files |
| --- | --- |
| Chunking + embeddings | `src/lib/rag.ts` |
| File ingestion | `src/routes/api/ingest.ts` |
| URL / crawl ingestion | `src/routes/api/ingest-url.ts`, `src/routes/api/ingest-crawl.ts` |
| Public RAG chat pipeline | `src/routes/api/public/widget-chat.ts` |
| Widget / outbound security | `src/lib/widget-guard.server.ts` |
| Workspace controls | `src/lib/workspace.functions.ts` |
| Auth middleware | `src/integrations/supabase/auth-middleware.ts` |
| MFA | `src/lib/mfa.functions.ts`, `src/lib/mfa-guard.ts` |
| Data deletion / compliance workflows | `src/lib/data-deletion.functions.ts`, `src/lib/enterprise.functions.ts` |
| Citation rendering | `src/components/documind/MessageContent.tsx`, `src/components/documind/Citation.tsx` |
| Database schema, RLS, RPCs | `supabase/migrations/` |
| Generated DB types | `src/integrations/supabase/types.ts` |

## Chunking strategy

`src/lib/rag.ts` currently uses a paragraph-aware heuristic:

- Approximate chunk target: **~800 tokens**
- Approximate overlap: **~150 tokens**
- Page number is attached from the starting location of each chunk
- Sentence / paragraph boundaries are preferred when selecting a cut point

The values are intentionally visible so they can be tested and changed rather than hidden behind framework defaults.

## Ingestion

`src/routes/api/ingest.ts` includes:

- File-type detection.
- 20 MB upload cap.
- Magic-byte validation.
- Rejection of obvious executable formats.
- PDF checks for embedded JavaScript / launch actions / embedded files.
- DOCX parsing with `mammoth`.
- PDF extraction with `unpdf`.
- CSV normalization into field/value blocks.
- Optional VirusTotal reputation screening.
- Workspace-membership verification and plan-cap checks.

## Retrieval and answer generation

The widget chat path performs more than a single `embed → top-k → prompt` call. The implementation includes:

- Workspace/widget context loading.
- Origin and domain validation.
- Fail-closed rate limiting.
- Query embedding and retrieval RPCs.
- Retrieved-context fencing / prompt-injection defanging.
- PII redaction in selected processing paths.
- Source citation handling.
- Usage / cost accounting.
- Unanswered-question classification.
- Optional lead extraction, sentiment, escalation, and webhook delivery.

See [`docs/IMPLEMENTATION_MAP.md`](docs/IMPLEMENTATION_MAP.md) for the code paths.

## Security boundaries

Notable controls visible in the repository:

- Postgres RLS and workspace membership checks.
- Server-only service-role access.
- HMAC widget / webhook signing helpers.
- Origin allowlists.
- SSRF guards for user-controlled URLs.
- Redirect blocking on outbound requests.
- Per-IP / per-widget rate limits with fail-closed circuit-breaker behavior.
- MFA / recovery-code handling.
- File type / magic-byte checks.
- Secret fields expected through environment variables rather than committed values.

These are **technical controls, not compliance or security certification**. The repository does not claim SOC 2, ISO 27001, HIPAA, PCI, a contractual SLA, or zero hallucinations.

## Evaluation / quality signals

The codebase contains practical quality telemetry such as:

- Similarity/confidence values.
- Unanswered-question detection.
- Feedback / escalation signals.
- Usage and answer-cache statistics.
- Unanswered clusters for review.

What is **not** claimed here is a formal published benchmark proving a specific accuracy, latency, hallucination, support-deflection, or uptime number.

## Local setup

### 1. Prerequisites

- Node.js 20+ or Bun
- Supabase / Postgres project
- AI gateway credentials
- Optional provider credentials for crawling, malware reputation checks, Turnstile, Sentry, and transactional email

### 2. Configure environment

```bash
cp .env.example .env
```

Fill in your own values. Never commit `.env`.

### 3. Install dependencies

Using Bun:

```bash
bun install
```

Or:

```bash
npm install
```

### 4. Database

Review and apply:

```text
supabase/migrations/
```

The public copy sanitizes historical privileged user IDs / emails and the Supabase project reference. Those placeholder seed values are intentionally **not deployment-ready**; configure your own admin bootstrap before applying the full history.

### 5. Run

```bash
npm run dev
```

or:

```bash
bun run dev
```

## Known limitations

- Public-review copy, not an exact deployment snapshot.
- Several integrations are provider-specific.
- Current evaluation signals are operational / heuristic; there is no published golden-dataset benchmark suite in this repository.
- LLM answers can still be wrong even when retrieval and citations are present.
- Compliance depends on deployment, contracts, provider configuration, retention choices, and operator processes.

## Public-repository sanitization

See [`docs/PUBLICATION_NOTES.md`](docs/PUBLICATION_NOTES.md).

## License

Source is published for technical review and portfolio inspection. See [`LICENSE`](LICENSE).
