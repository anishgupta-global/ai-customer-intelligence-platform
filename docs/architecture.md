# Architecture

Full rationale, alternatives, and tradeoffs live in [IMPLEMENTATION_PLAN.md](../IMPLEMENTATION_PLAN.md).

## System overview

```mermaid
flowchart LR
  subgraph Sources
    W[Webhooks / Zapier / Make]
    E[Email-in]
    N[Native connectors]
  end
  W --> API
  E --> API
  N --> API
  API[apps/api NestJS] -->|enqueue| Q[(Redis / BullMQ)]
  Q --> WK[apps/worker]
  WK -->|normalize → enrich → embed → cluster → score| PG[(PostgreSQL + pgvector)]
  API --> PG
  WEB[apps/web Next.js] --> API
  WK -.->|LLM calls| LLM[Claude / OpenAI / mock]
```

## Pipeline stages

| Queue       | Does                                                         | Cost note                          |
| ----------- | ------------------------------------------------------------ | ---------------------------------- |
| `normalize` | Validate against common schema, content-hash dedup, persist  | Duplicates **never** reach the LLM |
| `enrich`    | ONE structured LLM call → 17 fields + confidence + rationale | Haiku-tier / mock; prompt cached   |
| `embed`     | Embedding vector (local hash default, OpenAI optional)       | $0 by default                      |
| `cluster`   | Nearest-centroid assignment via pgvector, else new cluster   | Pure SQL + arithmetic              |
| `score`     | Aggregate signals → weighted, explainable 0–100 score        | No LLM involved                    |

All stages are idempotent, retried 5× with exponential backoff, and safe to
replay (at-least-once delivery + upserts).

## Key design decisions

- **3 deployable processes** (api, worker, web) — no microservices at this scale.
- **One database**: Postgres is both system of record and vector store (pgvector).
  A vector-store adapter boundary exists for a later Qdrant swap.
- **Provider-agnostic AI**: `LLM_PROVIDER=mock|anthropic|openai` — the mock
  provider makes the whole platform runnable with zero API keys.
- **Explainability contract**: every enrichment stores per-field rationale,
  model, and prompt version; every score stores its full breakdown.
