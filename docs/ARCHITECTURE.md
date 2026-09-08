# DocuMind Architecture

## Ingestion path

```mermaid
sequenceDiagram
    participant User
    participant API as Ingestion API
    participant Parse as Parser / sanitizer
    participant Embed as Embedding API
    participant DB as Postgres / vector store

    User->>API: File or URL + workspace
    API->>API: Auth / membership / quota checks
    API->>Parse: Validate type + extract text
    Parse->>Parse: Normalize + chunk + page provenance
    Parse->>Embed: Chunk batch
    Embed-->>API: Vectors
    API->>DB: Store document + chunks + embeddings
```

## Query path

```mermaid
sequenceDiagram
    participant Visitor
    participant Widget
    participant Guard as Public-endpoint guard
    participant DB as Postgres / vector RPC
    participant LLM
    participant Telemetry

    Visitor->>Widget: Question
    Widget->>Guard: Widget key, origin, token, request
    Guard->>Guard: Rate limit / origin / input checks
    Guard->>DB: Widget context + retrieval query
    DB-->>Guard: Ranked chunks + metadata
    Guard->>Guard: Fence retrieved text / assemble context
    Guard->>LLM: Question + retrieved context
    LLM-->>Guard: Answer
    Guard->>Telemetry: Citations / confidence / usage / unanswered signal
    Guard-->>Widget: Streamed answer + sources
```

## Security boundaries

- Browser/widget input is untrusted.
- Workspace membership is checked server-side.
- Service-role credentials are server-only.
- User-controlled URLs are subject to SSRF guards.
- Cross-origin widget access is controlled through allowlists.
- Retrieval content is treated as untrusted reference material and fenced before model use.
