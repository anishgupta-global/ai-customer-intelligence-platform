# AI Customer Intelligence Platform — Implementation Plan

**Status:** DRAFT — awaiting approval. No implementation code has been written.
**Date:** 2026-07-23
**Author role:** Staff Engineer / AI Architect / PM / DevOps lead
**Repo slug (proposed):** `ai-customer-intelligence-platform` (working name: **Signalhouse** — rename optional)

---

## Executive Summary — Key Decisions Up Front

| #   | Decision         | Choice                                                                                                                | Why                                                                                                                            | Rejected alternative                                                                                                  |
| --- | ---------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| D1  | Language/stack   | **TypeScript everywhere** (Next.js + NestJS + BullMQ)                                                                 | One language, shared types end-to-end, one CI toolchain, cheapest to maintain solo                                             | FastAPI (Python) — better ML libs, but splits the codebase into 2 languages for a product whose "ML" is LLM API calls |
| D2  | Vector store     | **pgvector inside Postgres**                                                                                          | Zero extra infra, fine to ~5–10M vectors with HNSW; behind an adapter interface                                                | Qdrant — better at 50M+ vectors; adopt later via the adapter, not now                                                 |
| D3  | Queue            | **BullMQ on Redis**                                                                                                   | Redis is already needed for cache/rate-limits; BullMQ gives retries, DLQ, repeatable jobs, dashboards for free                 | Kafka — real streaming semantics but heavy ops cost; unjustified below ~1k events/sec                                 |
| D4  | LLM strategy     | **Tiered: Haiku-class for per-item enrichment, Sonnet-class for cluster-level reasoning, batch API + prompt caching** | 90%+ of tokens are classification — cheapest model wins; expensive reasoning runs on clusters (hundreds), not items (millions) | One big model for everything — 10–20× the cost for marginal gain                                                      |
| D5  | Platform breadth | **3 universal connectors (Webhook-in, Email-in, Zapier/Make-compatible) + native connectors**                         | The universal trio makes _dozens_ of platforms work on day 1 with zero code; native connectors added incrementally             | Building 19 native connectors before launch — months of work, most idle                                               |
| D6  | Deployment       | **Docker Compose self-host first; Fly.io/Railway recipe for cloud**                                                   | Open-source starter must run with one command; cheapest possible footprint (1 VM)                                              | K8s/Terraform first — premature; kept as Phase-4 path                                                                 |
| D7  | License          | **Apache-2.0**                                                                                                        | Max adoption + patent grant; right for a "SaaS starter" positioning                                                            | AGPL-3.0 — protects against cloud resellers but scares enterprise contributors                                        |

Everything below expands and justifies these.

---

## 1. Product Vision

**One-liner:** An autonomous platform that turns raw, scattered customer feedback into ranked, revenue-quantified product decisions — continuously, without analysts.

**Problem.** PM teams receive feedback across 10–20 channels. Today it is analyzed manually (tagging spreadsheets, quarterly "voice of customer" decks), which is slow (days–weeks), lossy (sampling bias), and backward-looking. By the time a trend is spotted, revenue is already at risk.

**Vision.** Feedback flows in from every channel automatically; within minutes each item is understood (intent, sentiment, severity, segment, root cause), merged with duplicates, clustered into themes, scored by business impact, and turned into _recommendations with confidence and revenue-at-risk_ — not dashboards someone still has to interpret. A PM asks questions in natural language and gets grounded, citable answers.

**Success metrics (product):**

- Time from feedback arriving → classified & clustered: **< 5 min** (p95)
- Analyst hours to produce a weekly VoC summary: **days → < 10 min review**
- % of feedback items auto-triaged without human touch: **> 90%**
- Recommendation precision (accepted by PM / total generated): **> 60%** target

**Non-goals (v1):** survey authoring, ticket deflection/support automation, CDP replacement, session-replay analytics.

## 2. User Personas

| Persona                                | Role                  | Needs                                                                                  | Key surface                         |
| -------------------------------------- | --------------------- | -------------------------------------------------------------------------------------- | ----------------------------------- |
| **Priya — Senior PM** (primary)        | Owns a product area   | "What should I build next and why?" Ranked opportunities, evidence links, roadmap ammo | Dashboard, Copilot, Recommendations |
| **Marco — Head of Product / CPO**      | Portfolio decisions   | Executive summary, sentiment & churn trends, revenue at risk by segment                | Exec dashboard, weekly digest       |
| **Sofia — Support/CX Lead**            | Runs Zendesk/Intercom | Emerging-issue alerts, regression detection after releases, dedup of bug reports       | Alerts, Trends, Jira sync           |
| **Dev — Platform Engineer**            | Self-hosts & extends  | 1-command deploy, clean connector SDK, no vendor lock-in, sane docs                    | Repo, docs, connector SDK           |
| **Ana — Data/Ops Analyst** (secondary) | Custom analysis       | API/exports, configurable scoring weights, explainable labels                          | REST API, scoring config            |

## 3. User Journey

1. **Setup (Dev/Admin, ~30 min):** `docker compose up` → create org → connect sources (OAuth for Zendesk/Slack/Intercom; paste webhook URL into anything else; forward a support mailbox). Set plan/ARR field mapping from CRM (optional).
2. **Ingestion (autonomous):** connectors sync on schedule or receive webhooks; items normalize into the common schema; pipeline enriches, embeds, clusters.
3. **First value (< 1 hour):** dashboard shows sentiment mix, top themes, emerging issues from historical backfill.
4. **Daily loop (Priya):** opens dashboard → "Emerging: checkout complaints +41% WoW, root cause PayPal timeout, $180k ARR affected" → clicks through to the 37 underlying items → accepts recommendation → one click creates a Jira ticket with evidence attached.
5. **Weekly loop (Marco):** Monday 8:00 digest in Slack/email: top movers, new opportunities, resolved regressions, revenue-at-risk delta.
6. **Ad-hoc (Copilot):** "Which complaints affect enterprise customers since v3.4?" → grounded answer with citations to feedback IDs.
7. **Continuous:** scoring re-runs as new evidence arrives; alerts fire on anomaly thresholds; tickets sync status back.

## 4. Functional Requirements

**FR-1 Connectors & ingestion**

- FR-1.1 Modular connector framework; new connector = 1 module implementing a small interface (see §10).
- FR-1.2 Universal connectors: inbound **Webhook**, **Email-in** (IMAP + forwarding address), **Zapier/Make/n8n-compatible endpoint** — any platform that can send email or webhooks works with zero code.
- FR-1.3 Native connectors (phased): Zendesk, Intercom, Slack, Discord, Gmail, Outlook, HubSpot, Salesforce, Jira, Notion, Google Forms, Typeform, App Store, Google Play, Reddit, X/Twitter, LinkedIn comments, website chat widget, call transcripts (file/API drop).
- FR-1.4 Incremental sync with cursors; webhook-first where the platform supports it; historical backfill on first connect.
- FR-1.5 No manual CSV required (CSV/JSONL import still exists as an escape hatch).

**FR-2 Normalization** — every item mapped to the common schema (§7), language-detected, PII-flagged, deduplicated by content hash + fuzzy match.

**FR-3 AI enrichment** — per item: intent, sentiment, emotion, urgency, topic, feature, journey stage, customer segment, severity, root cause (hypothesis), competitor mention, product area, category, confidence, business impact, revenue risk, suggested labels; every field carries a confidence and a one-line rationale (explainability).

**FR-4 Customer intelligence** — clustering of similar feedback; duplicate merge; feature-request tracking; emerging-issue & regression detection; sentiment trends; churn/activation/onboarding/adoption/pricing signal detection; competitor & bug-frequency tracking; roadmap demand tracking.

**FR-5 Product intelligence & recommendations** — for each opportunity: what changed, why, who's affected, severity, revenue at risk, recommendation, expected impact, confidence — with links to every underlying feedback item (grounding; no uncited claims).

**FR-6 Opportunity scoring** — weighted, org-configurable formula (§9.5); weights editable in UI; score history kept.

**FR-7 PM Copilot** — natural-language Q&A over feedback + aggregates via tool-calling (SQL/aggregate tools + vector search); answers cite feedback IDs; conversation history per user.

**FR-8 Automation** — scheduled jobs: connector sync, classification, trend detection, report generation, recommendation refresh, email digest, Slack digest, executive summary, GitHub issue / Jira ticket creation (outbound actions always attach evidence).

**FR-9 Dashboard** — health metrics, sentiment, feature requests, emerging trends, opportunity ranking, roadmap suggestions, top complaints, segments, revenue risk, weekly summary. Filterable by source/segment/product area/time.

**FR-10 Admin** — org/user management, RBAC, API keys, connector config, scoring config, alert thresholds, audit log.

## 5. Non-Functional Requirements

| Area          | Requirement                                                                                                |
| ------------- | ---------------------------------------------------------------------------------------------------------- |
| Latency       | Item ingested → enriched & visible: p95 < 5 min; dashboard queries p95 < 500 ms; copilot first token < 3 s |
| Throughput    | Design for 100k items/day on 1 VM; scale path to 5M/day (§16)                                              |
| Availability  | 99.5% self-host target; pipeline tolerates worker crashes (at-least-once + idempotency)                    |
| Durability    | Raw payloads retained; enrichment reproducible (model+prompt versioned)                                    |
| Multi-tenancy | Org-scoped everything; optional Postgres RLS; no cross-tenant leakage                                      |
| Cost          | LLM cost < $0.002/item enriched at defaults (§18); runs on a $20–40/mo VM                                  |
| Privacy       | PII detection + optional redaction before LLM calls; data residency = wherever you host it                 |
| Extensibility | New connector ≤ 1 day; new enrichment field = prompt+schema change, no migration of old data required      |
| I18n          | Feedback in any language; enrichment normalized to English labels + original preserved                     |

## 6. Technical Architecture

```
                        ┌────────────────────────────────────────────────┐
  Zendesk/Intercom/…    │                   apps/api (NestJS)            │
  Webhooks / Email  ───▶│  REST /v1 + OpenAPI   Auth   Webhook receiver  │
  Polling connectors    └───────┬────────────────────────────▲───────────┘
        │                       │ enqueue                    │ queries
        ▼                       ▼                            │
┌───────────────┐        ┌─────────────┐             ┌───────┴────────┐
│ apps/worker   │        │ Redis        │             │ apps/web       │
│ (BullMQ)      │◀──────▶│ queues/cache │             │ Next.js        │
│ sync→normalize│        └─────────────┘             │ dashboard+chat │
│ →enrich→embed │                                     └────────────────┘
│ →cluster→score│        ┌──────────────────────────┐
│ →recommend    │◀──────▶│ PostgreSQL (+ pgvector)  │
│ →notify/digest│        │ system of record + vecs  │
└──────┬────────┘        └──────────────────────────┘
       │ outbound
       ▼
  Slack / Email / Jira / GitHub          LLM providers (Claude primary,
                                         OpenAI fallback, via adapter)
```

- **Clean Architecture / DDD-lite:** domain logic in `packages/core` (entities: FeedbackItem, Enrichment, Cluster, Opportunity, Recommendation; pure TS, no framework imports). NestJS provides DI; repositories abstract Postgres (Repository Pattern); LLM + vector + queue behind ports/adapters so any of D1–D3 can be swapped.
- **Event-driven:** every pipeline stage consumes a queue and emits the next event (`item.ingested → item.normalized → item.enriched → item.embedded → cluster.updated → opportunity.scored`). Stages are independently retryable and horizontally scalable.
- **3 deployable processes only** (api, worker, web) — deliberately few moving parts. Feature flags (env/DB-driven via `packages/config`) gate expensive features (copilot, auto-ticketing).

**Why not microservices:** at this scale they add network failure modes and deploy complexity with zero benefit. The queue boundaries already give us independent scaling of the only hot path (workers).

## 7. Database Design (PostgreSQL 16 + pgvector)

Multi-tenant: every table carries `org_id`; composite indexes lead with it. Migrations via Drizzle ORM (typed, SQL-first).

```
organizations(id, name, plan, settings jsonb, created_at)
users(id, email, name, created_at)
memberships(org_id, user_id, role)                       -- owner|admin|analyst|viewer
api_keys(id, org_id, name, key_hash, scopes[], last_used_at)

connectors(id, org_id, type, name, config_encrypted, status, schedule_cron, created_at)
connector_runs(id, connector_id, started_at, finished_at, status, cursor jsonb,
               items_in, items_new, error)

feedback_items(id, org_id, connector_id, external_id, source, channel,
               ts, language, customer jsonb, company jsonb, plan, region,
               journey_stage, product_version, message text, attachments jsonb,
               metadata jsonb, content_hash, dedup_of nullable, created_at)
      UNIQUE(org_id, source, external_id); UNIQUE(org_id, content_hash) soft
enrichments(item_id PK/FK, org_id, intent, sentiment, emotion, urgency, topic,
            feature, journey_stage, segment, severity, root_cause, competitor,
            product_area, category, business_impact, revenue_risk numeric,
            labels text[], confidence numeric, rationale jsonb,
            model, prompt_version, enriched_at)
embeddings(item_id PK/FK, org_id, vec vector(768), model)   -- HNSW index

clusters(id, org_id, title, summary, kind,                  -- theme|bug|feature_request|…
         status, item_count, first_seen, last_seen, centroid vector(768),
         trend jsonb, merged_into nullable)
cluster_members(cluster_id, item_id, similarity)

scoring_configs(id, org_id, name, weights jsonb, is_active) -- configurable formula
opportunities(id, org_id, cluster_id, score numeric, score_breakdown jsonb,
              revenue_at_risk numeric, affected_segments jsonb, status, updated_at)
recommendations(id, org_id, opportunity_id, problem, root_cause, affected,
                revenue_risk, recommendation, expected_impact, confidence,
                evidence_item_ids uuid[], status,           -- proposed|accepted|dismissed|shipped
                external_refs jsonb, created_at)            -- jira/github links

alerts(id, org_id, rule jsonb, last_fired_at)
digests(id, org_id, kind, period, content jsonb, sent_at)
copilot_conversations(id, org_id, user_id, messages jsonb, created_at)
audit_log(id, org_id, actor, action, target, at)
feature_flags(org_id, flag, value)
```

**Why relational + jsonb hybrid:** enrichment fields queried/aggregated constantly → real columns; long-tail metadata → jsonb. **Why evidence_item_ids on recommendations:** explainability is a hard requirement — every AI claim must be traceable to rows. **Retention:** raw payload kept in `metadata`; partitioning of `feedback_items` by month is the documented path past ~20M rows.

## 8. API Design

REST, versioned `/v1`, OpenAPI 3.1 auto-generated from NestJS decorators (Swagger UI at `/docs`). Auth: session cookie (web) or `Authorization: Bearer <api-key>`.

```
POST   /v1/ingest/webhook/:connectorId     # universal inbound (HMAC-signed)
POST   /v1/ingest/items                    # programmatic ingestion (batch)
GET    /v1/items?filters…                  # cursor-paginated
GET    /v1/items/:id                       # incl. enrichment + rationale
GET    /v1/clusters | /v1/clusters/:id
GET    /v1/opportunities?sort=score
GET    /v1/recommendations | PATCH /:id    # accept/dismiss
POST   /v1/recommendations/:id/export      # → jira|github
GET    /v1/trends?metric=sentiment&window=…
POST   /v1/copilot/query                   # SSE stream, returns citations
CRUD   /v1/connectors  (+ POST /:id/sync, GET /:id/runs)
CRUD   /v1/scoring-configs
GET    /v1/dashboard/summary               # one aggregate call for the exec view
CRUD   /v1/orgs /v1/users /v1/api-keys     # admin
GET    /healthz /readyz /metrics           # ops
```

Conventions: cursor pagination everywhere, RFC 7807 problem+json errors, idempotency keys on all POSTs, per-key rate limits (Redis), webhooks out (`recommendation.created`, `alert.fired`) for extensibility.

## 9. AI Pipeline

**9.1 Stages (all async, all idempotent):**

```
normalize → dedup gate → enrich (LLM) → embed → cluster-assign → score → recommend → notify
```

**9.2 Dedup gate (before any LLM spend):** exact `content_hash` hit → link as duplicate, copy enrichment, **skip LLM entirely**. Near-dup (embedding sim > 0.97 within 30 days) → same. This alone typically cuts LLM cost 20–40%.

**9.3 Enrichment:** single structured-output call per item (Haiku-class model, JSON schema enforced, temperature 0). All 17 fields in one call — never one call per field. Micro-batching: up to 20 short items per request where provider allows; Anthropic **Batch API** (50% discount) for backfills and non-urgent queues; **prompt caching** for the static instruction block (~90% of prompt tokens cached). Output includes per-field `confidence` and `rationale` → stored → rendered in UI (explainability requirement). Prompts live in `packages/ai/prompts/` and are **versioned**; `prompt_version` + `model` stored on every row so enrichment is reproducible and re-runnable.

**9.4 Embedding + clustering:** open-source embedding model by default (e.g. `bge-base` via ONNX in-process — $0, no API) with an adapter to hosted APIs. Incremental clustering: nearest-centroid assignment (pgvector HNSW) if sim ≥ θ, else new candidate cluster; nightly consolidation job (HDBSCAN over recent vectors) merges/splits and asks the mid-tier LLM to (re)title + summarize each changed cluster — LLM runs per _cluster_, not per item.

**9.5 Scoring (no LLM — pure math, cheap, explainable, configurable):**

```
score = Σ wᵢ · normalized(signalᵢ)
signals: frequency, trend_velocity, revenue_sum, ARR/MRR of affected accounts,
         company_size_mix, strategic_tag, churn_risk, severity, confidence,
         business_impact
```

Weights in `scoring_configs.weights` (UI-editable); `score_breakdown` stores each term so every ranking is inspectable.

**9.6 Recommendations:** scheduled job over top-N opportunities; Sonnet-class model receives the cluster summary, trend stats, affected-account roll-up, and sample verbatims → emits problem / root cause / affected / revenue risk / recommendation / expected impact / confidence, **with mandatory `evidence_item_ids`**. Guardrail: any output citing zero items is rejected and retried once, then dropped (anti-hallucination).

**9.7 Copilot:** tool-calling agent (Sonnet-class) with 4 tools: `sql_aggregate` (whitelisted, org-scoped, read-only views), `vector_search`, `get_cluster`, `get_trend`. Answers stream via SSE and must cite item/cluster IDs. No raw-SQL from the model — tools take typed params (injection-safe).

**9.8 Model adapter:** `packages/ai/llm/` exposes `complete(schema, prompt, tier)` with tiers `cheap|smart`; providers: Anthropic (primary), OpenAI (fallback), Ollama (local, for self-hosters who want $0). Provider chosen by config, failover on 5xx/429.

**9.9 Eval harness:** golden set of ~200 labeled items in `packages/ai/evals/`; CI job scores enrichment accuracy on every prompt change; drift monitor compares weekly label distributions.

## 10. Workflow Architecture

**Queues (BullMQ):** `sync`, `normalize`, `enrich`, `enrich-batch`, `embed`, `cluster`, `score`, `recommend`, `notify`, `digest`, `export`, `dlq`.

**Connector SDK — adding a platform is one file:**

```ts
interface Connector {
  meta: { type: string; auth: "oauth2" | "apikey" | "webhook" | "imap"; schedule?: string };
  validateConfig(cfg): Result;
  backfill?(cfg, cursor): AsyncIterable<RawItem>; // historical
  poll?(cfg, cursor): Promise<{ items: RawItem[]; nextCursor }>;
  parseWebhook?(req): RawItem[]; // push-based
  normalize(raw: RawItem): NormalizedFeedback; // → common schema
}
```

Registered in a manifest; UI config form generated from a zod schema; contract-tested against recorded fixtures. Webhook-first where possible (free, instant), polling with cursors otherwise, per-connector rate-limit budgets.

**Scheduling:** BullMQ repeatable jobs (cron) — connector syncs (per-connector cron), trend detection (hourly), consolidation clustering (nightly), recommendation refresh (6h), digests (daily/weekly per org), Jira/GitHub sync (15 min). All schedules org-configurable.

**Delivery semantics:** at-least-once + idempotency keys (`org:source:external_id`) = effectively-once. Retries: exponential backoff ×5 → DLQ with UI surfacing and one-click replay (§21).

## 11. Folder Structure

```
ai-customer-intelligence-platform/
├── apps/
│   ├── web/                  # Next.js 15 (App Router) — dashboard, copilot, admin
│   ├── api/                  # NestJS — REST /v1, auth, webhooks, OpenAPI
│   └── worker/               # BullMQ processors (pipeline stages, schedules)
├── packages/
│   ├── core/                 # domain entities, services, ports (pure TS, no deps)
│   ├── db/                   # Drizzle schema, migrations, repositories
│   ├── ai/                   # llm adapter, prompts/ (versioned), embeddings, evals/
│   ├── connectors/           # one folder per connector + sdk/ + fixtures/
│   ├── config/               # zod-validated env + feature flags
│   └── shared/               # DTOs, event names, utils (shared web↔api↔worker)
├── infra/
│   ├── docker/               # Dockerfiles (api, worker, web)
│   ├── compose/              # docker-compose.yml + compose.prod.yml
│   └── terraform/            # optional, Phase 4
├── docs/                     # architecture.md, diagrams/, connectors.md, api.md
├── scripts/                  # seed sample data, dev bootstrap, backfill
├── .github/workflows/        # ci.yml, release.yml
├── turbo.json  pnpm-workspace.yaml  .env.example  docker-compose.yml
└── README.md  CONTRIBUTING.md  LICENSE  SECURITY.md
```

Monorepo via **pnpm workspaces + Turborepo** (task caching keeps CI fast/cheap).

## 12. Technology Choices (justification + tradeoffs)

| Layer         | Choice                                                                  | Why                                                                                           | Alternatives & tradeoff                                                                      |
| ------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Frontend      | Next.js 15, React 19, TS, Tailwind, shadcn/ui, TanStack Query, Recharts | Industry default, SSR for dashboard speed, huge contributor familiarity                       | Remix/SvelteKit — fine, smaller hiring/contributor pool                                      |
| Backend       | NestJS 10 (Fastify adapter)                                             | Built-in DI (SOLID), modules map to DDD contexts, first-class OpenAPI, same language as front | FastAPI — great, but 2-language repo doubles toolchain; Express — no structure, DI bolted on |
| ORM           | Drizzle                                                                 | Typed, SQL-first, painless migrations, lighter than Prisma at runtime                         | Prisma — nicer DX, heavier engine, weaker raw-SQL story for analytics queries                |
| DB            | PostgreSQL 16 + pgvector                                                | One database = system of record **and** vector store; RLS available                           | +Qdrant — only when vectors > ~10M (adapter ready)                                           |
| Queue         | BullMQ + Redis 7                                                        | See D3                                                                                        | Kafka/RabbitMQ/SQS — documented upgrade path in `core` port                                  |
| LLM           | Claude (Haiku/Sonnet tiers) primary; OpenAI fallback; Ollama local      | Cost tiering + provider independence                                                          | Single provider — lock-in + outage risk                                                      |
| Embeddings    | bge-base ONNX in-process (default, $0)                                  | No per-item API cost at millions of items                                                     | OpenAI/Voyage embeddings — better quality, adds cost; switchable                             |
| Auth          | Auth.js v5 + org RBAC                                                   | OSS-friendly, OAuth in minutes, no SaaS dependency                                            | Clerk/Auth0 — faster but paid + lock-in (wrong for OSS starter)                              |
| Infra         | Docker Compose; GH Actions; GHCR                                        | 1-command self-host                                                                           | K8s+Terraform — Phase 4 only                                                                 |
| Observability | pino + OpenTelemetry + Prometheus /metrics + Grafana (compose profile)  | Vendor-neutral, self-hostable                                                                 | Datadog — $$, closed                                                                         |

## 13. Third-Party Integrations

**Inbound (feedback sources)** — phased; ✅ = MVP:

- **Universal (MVP, unlock "everything"):** ✅ Inbound Webhook (HMAC), ✅ Email-in (IMAP + forwarding address → covers Gmail/Outlook/any helpdesk), ✅ Zapier/Make/n8n-compatible endpoint (their catalogs = 5,000+ apps feeding us day 1), ✅ CSV/JSONL escape hatch.
- **Native wave 1 (MVP):** ✅ Zendesk (OAuth, incremental export API), ✅ Intercom (OAuth, conversations API), ✅ Slack (Events API, channel subscribe), ✅ Google Play (Publisher reviews API), ✅ Apple App Store (RSS/App Store Connect).
- **Wave 2:** Discord, HubSpot, Jira (inbound comments), Notion, Typeform, Google Forms, Reddit (API), website chat widget (embeddable JS).
- **Wave 3:** Salesforce, X/Twitter (API cost-gated behind flag), LinkedIn comments (no official API — via manual export/Zapier, flagged honestly), call transcripts (Whisper/AssemblyAI file drop + Gong/Fireflies webhooks).

**Outbound:** Slack (digests, alerts), Email (Resend/SMTP), Jira Cloud (ticket create + status sync), GitHub Issues, generic webhooks out.
**AI:** Anthropic, OpenAI, Ollama. **CRM enrichment (optional):** HubSpot/Salesforce account → ARR/plan/size mapping for revenue-risk math.

## 14. Authentication Strategy

- **Web users:** Auth.js v5 — Google + GitHub OAuth + email magic link. Session = httpOnly secure cookie (JWT strategy, 15-min access / rotating refresh).
- **Tenancy & RBAC:** users ↔ orgs via `memberships.role` ∈ owner/admin/analyst/viewer; every query org-scoped at the repository layer; optional Postgres RLS as defense-in-depth (flag).
- **API:** per-org API keys (`sk_live_…`), stored **hashed** (SHA-256), scoped (`ingest:write`, `read`, `admin`), rate-limited per key.
- **Inbound webhooks:** per-connector HMAC secret, timestamp + signature verification, replay-window rejection.
- **Connector credentials:** OAuth tokens/API keys encrypted at rest (AES-256-GCM, key from `ENCRYPTION_KEY` env; KMS optional); never logged; auto-refresh for OAuth.
- **SSO/SAML/SCIM:** Phase 4 (enterprise), via WorkOS or `@node-saml`.

## 15. Deployment Strategy

- **Local/dev:** `docker compose up` → postgres, redis, api, worker, web, (grafana profile). Seed script loads sample data so the dashboard is alive in minutes.
- **Self-host prod (default):** `compose.prod.yml` on one VM (Hetzner CX22 ~€4/mo runs the whole stack at low volume) + Caddy for TLS. Nightly `pg_dump` to object storage.
- **Cloud recipe:** Fly.io/Railway/Render guides (api+worker as services, managed Postgres/Redis); Vercel optional for `web` only.
- **Images:** multi-stage Dockerfiles → GHCR, tagged by release; migrations run as a release step (`drizzle-kit migrate`) before new containers receive traffic.
- **Config:** 12-factor, everything via env vars validated by zod at boot (fail fast); `.env.example` exhaustive; **no secrets in repo or images**.

## 16. Scaling Strategy

| Bottleneck (in order hit) | Signal                           | Response                                                                                     |
| ------------------------- | -------------------------------- | -------------------------------------------------------------------------------------------- |
| Enrichment throughput     | `enrich` queue depth ↑           | Horizontal: more worker replicas (stateless); raise LLM concurrency; shift bulk to Batch API |
| LLM rate limits           | 429s                             | Provider failover, token-bucket per provider, batch mode                                     |
| Postgres reads            | dashboard p95 ↑                  | Read replica + materialized views for aggregates (refreshed by worker)                       |
| Vector search             | HNSW recall/latency at ~10M vecs | Swap adapter → Qdrant; partition per org                                                     |
| feedback_items size       | >20M rows                        | Monthly partitioning (documented, migration ready)                                           |
| Queue                     | Redis CPU                        | Redis cluster, or port to SQS/Kafka behind the queue interface                               |

Design guarantees that make this safe: workers stateless, stages idempotent, all infra behind ports/adapters, org_id sharding key everywhere.

## 17. Security Considerations

- OWASP ASVS-aligned: zod validation on every boundary, parameterized queries only (Drizzle), CSRF on session routes, strict CORS, security headers (helmet), rate limiting.
- **Tenant isolation:** org_id enforced in repository layer + optional RLS; integration tests assert cross-tenant queries return zero rows.
- **Secrets:** env-only, encrypted connector creds (§14), key rotation procedure documented.
- **PII:** detection pass (regex + NER) at normalization; optional redaction _before_ text leaves for LLM APIs; configurable retention/deletion job (GDPR right-to-erasure endpoint).
- **LLM-specific:** prompt-injection hardening — feedback text is always wrapped as untrusted data, never as instructions; copilot tools are typed/whitelisted (no model-generated SQL); outbound actions (Jira/GitHub) require human accept unless org enables auto-mode.
- **Supply chain:** pnpm lockfile, Dependabot, `pnpm audit` in CI, pinned Docker digests, SECURITY.md with disclosure policy.
- Audit log for every admin/config/export action.

## 18. Cost Optimization (first-class requirement)

| Lever                                              | Effect                                          |
| -------------------------------------------------- | ----------------------------------------------- |
| Dedup gate before LLM (§9.2)                       | −20–40% enrichment calls                        |
| Haiku-tier for per-item work                       | ~10–20× cheaper than frontier models            |
| One structured call for all 17 fields              | vs. per-field calls: −94%                       |
| Prompt caching (static instruction block)          | −~85% input-token cost on enrichment            |
| Batch API for backfills/non-urgent                 | −50% on those tokens                            |
| LLM reasoning at **cluster** level, not item level | recommendations cost ~$0.01/day/org, not $/item |
| Local ONNX embeddings                              | $0 vs ~$0.02/1k items hosted                    |
| Scoring = arithmetic, not LLM                      | $0                                              |
| Per-org daily LLM budget + kill switch             | hard cost ceiling, alert at 80%                 |
| Materialized views for dashboard                   | no repeated heavy aggregates                    |
| Turborepo remote cache + path-filtered CI          | minutes, not hours, of Actions usage            |

**Estimated unit cost at defaults:** ≈ $0.0006–0.002 per item enriched → 100k items/mo ≈ **$60–200/mo LLM + one small VM**. Every estimate and knob documented in `docs/costs.md`.

## 19. Logging

- **pino** structured JSON everywhere; fields: `ts, level, org_id, request_id, job_id, item_id, connector, stage, latency_ms`.
- Request-ID propagated api → queue → worker (trace correlation).
- Levels by env; **never log:** message bodies at info+, credentials, tokens, PII (serializer redaction list enforced in `packages/shared/logger`).
- LLM call log (model, tokens in/out, cost, latency, prompt_version) → own table → powers the cost dashboard.
- Compose profile ships Loki + Grafana for self-hosters; plain stdout JSON works with any collector.

## 20. Monitoring

- `/metrics` (Prometheus): queue depth & age per queue, jobs processed/failed, enrichment latency histograms, LLM cost counters, connector sync lag, HTTP RED metrics, DB pool stats.
- OpenTelemetry traces (api → worker spans), OTLP exporter (works with Grafana Tempo/Jaeger/Honeycomb).
- Grafana dashboards shipped as JSON in `infra/grafana/`: Pipeline Health, LLM Cost, Connector Status, API.
- Alert rules (Prometheus, shipped): DLQ > 0 for 15 min, queue age > 10 min, connector failing > 3 runs, LLM budget 80%, p95 API > 1 s.
- `/healthz` (liveness) + `/readyz` (DB/Redis checks); worker heartbeat key in Redis surfaced in admin UI.
- **Product analytics:** none by default (privacy); optional self-hosted PostHog flag.

## 21. Error Recovery

- **Retries:** exponential backoff + jitter, ×5 per job class → **DLQ** with full payload + error; admin UI lists DLQ with one-click replay (idempotency makes replay safe).
- **Poison messages:** schema-validated at dequeue; invalid → DLQ immediately (no retry burn).
- **Connector failures:** run-level status + cursor checkpointing — a crashed sync resumes from last cursor, never re-imports (idempotent upsert by `external_id`).
- **LLM failures:** provider failover chain; malformed JSON → 1 repair retry → mark `enrichment_status=failed` (re-runnable batch job); items remain visible un-enriched rather than lost.
- **Partial pipeline degradation:** stages decoupled — if enrichment is down, ingestion still lands data; catch-up drains automatically.
- **Data recovery:** raw payload always stored → any stage re-computable; nightly `pg_dump` + WAL archiving recipe; documented restore runbook in `docs/runbooks/`.
- **Graceful shutdown:** workers stop taking jobs on SIGTERM, finish in-flight (30 s), BullMQ stalled-job detection re-queues the rest.

## 22. Testing Strategy

| Layer              | Tooling                                             | Scope                                                                                                 |
| ------------------ | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Unit               | Vitest                                              | `core` domain logic, scoring math, normalizers — fast, no I/O                                         |
| Integration        | Vitest + Testcontainers (pg, redis)                 | repositories, queue flows, API modules                                                                |
| Connector contract | recorded fixtures per connector (`fixtures/*.json`) | `normalize()` output matches schema; replayed webhooks parse; **required for every new connector PR** |
| AI evals           | golden set (~200 labeled items)                     | enrichment accuracy per field; runs on prompt/model change; threshold gate                            |
| E2E                | Playwright                                          | login → connect webhook source → seed items → see dashboard/recommendation → copilot query            |
| Load (smoke)       | k6 script                                           | 1k items/min through pipeline in CI-nightly                                                           |

LLM calls in tests: recorded/mocked by default (deterministic, $0); a manual `eval` workflow hits real APIs. Coverage gate 80% on `core`/`db`; mutation testing optional later.

## 23. CI/CD Pipeline (GitHub Actions)

- **`ci.yml` (PRs):** pnpm install (cached) → turbo-filtered lint + typecheck + unit + integration (services: pg/redis) → build → connector contract tests → `pnpm audit`. Path filtering + Turbo cache keeps typical PR < 5 min.
- **`e2e.yml`:** Playwright against compose stack on main + nightly.
- **`ai-evals.yml`:** triggered by changes under `packages/ai/prompts/**` (manual approval gate — spends real tokens).
- **`release.yml`:** release-please → semver tag → build multi-arch images → push GHCR → GitHub Release with changelog; optional auto-deploy job (Fly/SSH-compose) behind repo secret.
- Branch protection: CI green + 1 review; conventional commits enforced.

## 24. Roadmap

| Phase                        | Duration | Delivers                                                                                                                                                                             |
| ---------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **0 — Foundation**           | 2 wk     | Monorepo, compose stack, auth+orgs, schema/migrations, queue skeleton, CI, seed data                                                                                                 |
| **1 — MVP**                  | 4 wk     | Universal connectors (webhook/email/zapier) + Zendesk/Intercom/Slack/Play/App Store, full pipeline (normalize→enrich→embed→cluster→score), dashboard v1, Slack+email digest, OpenAPI |
| **2 — Intelligence**         | 3 wk     | Recommendations engine, trend/regression/anomaly detection, configurable scoring UI, alerts, Jira/GitHub export                                                                      |
| **3 — Copilot & automation** | 3 wk     | PM copilot (tool-calling, citations, SSE), exec summary, auto-ticketing flag, wave-2 connectors                                                                                      |
| **4 — Scale & enterprise**   | ongoing  | Qdrant adapter, partitioning, read replicas, SSO/SAML, RLS default, Terraform, wave-3 connectors                                                                                     |

## 25. MVP Definition

**In:** multi-tenant auth/orgs · universal connectors (webhook, email-in, Zapier-compatible) · 5 native connectors (Zendesk, Intercom, Slack, Google Play, App Store) · normalization + dedup · full 17-field enrichment with confidence+rationale · embeddings + incremental clustering · configurable opportunity scoring · dashboard (sentiment, trends, top themes, opportunity ranking) · weekly Slack/email digest · REST API + OpenAPI · docker-compose one-command deploy · sample data + docs + CI.

**Out (MVP):** copilot chat, auto-generated recommendations (Phase 2 — MVP shows scored opportunities with evidence), Jira/GitHub write-back, wave-2/3 connectors, SSO, Terraform.

**MVP acceptance test:** fresh clone → `docker compose up` → connect a webhook + forward a mailbox → within 30 min the dashboard shows clustered, scored, explainable themes from real feedback, and Monday's digest arrives in Slack.

## 26. Future Enhancements

Revenue-weighted roadmap simulation (“if we fix X, projected NRR impact”) · closed-loop learning (PM accepts/dismisses → scoring weights auto-tune) · “announce back” — auto-draft changelog/emails to affected customers when a recommendation ships · session-replay & product-analytics joins (PostHog/Amplitude) · voice-of-customer benchmarks across industries (opt-in, anonymized) · fine-tuned local classifier distilled from LLM labels (drives per-item LLM cost → ~$0) · mobile digest app · plugin marketplace for community connectors.

## 27. GitHub Repository Structure

Single public monorepo (see §11) plus:
`README.md` · `LICENSE` (Apache-2.0) · `CONTRIBUTING.md` (setup, connector how-to, commit convention) · `CODE_OF_CONDUCT.md` · `SECURITY.md` · `.github/` (issue templates: bug/feature/connector-request; PR template with checklist; `workflows/`) · `docs/` (architecture.md with Mermaid diagrams, connectors.md, api.md, costs.md, runbooks/) · `examples/` (webhook payloads, sample dataset, Zapier zap template) · Discussions enabled · labels seeded (`good-first-issue: new connector` is the deliberate community wedge — the SDK makes connectors the perfect first PR).

## 28. README Structure

1. Hero: name, one-liner, badges (CI, license, release), 60-sec animated GIF of the dashboard
2. What it does (3 bullets) + architecture diagram (Mermaid)
3. **Quickstart:** `git clone && cp .env.example .env && docker compose up` → localhost:3000 (with seeded demo data)
4. Connect your feedback (webhook / email / native connectors table with status matrix)
5. How it works (pipeline diagram, enrichment fields, scoring formula)
6. Configuration reference (env table) · 7. API (link to OpenAPI/Swagger) · 8. Deployment guides · 9. Cost expectations (honest $/1k items table) · 10. Roadmap · 11. Contributing (esp. "write a connector in 1 day") · 12. License

## 29. License Recommendation

**Apache-2.0.** Rationale: (a) SaaS-starter positioning wants maximum adoption and enterprise comfort; (b) explicit patent grant matters for AI tooling; (c) MIT lacks the patent grant; (d) AGPL-3.0 would deter the exact companies most likely to adopt and contribute connectors. If the goal later shifts to "protect a commercial cloud offering," relicense new versions AGPL or adopt open-core — that door stays open while we hold copyright via a lightweight DCO (no CLA friction).

## 30. Risks & Tradeoffs

| Risk                                                 | Likelihood | Impact   | Mitigation                                                                                                                               |
| ---------------------------------------------------- | ---------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| LLM cost blowup at scale                             | Med        | High     | §18 levers, per-org budgets + kill switch, distilled local classifier on roadmap                                                         |
| Hallucinated insights erode trust                    | Med        | High     | Grounding contract: every claim carries evidence IDs or is rejected; confidence shown; eval harness gates prompt changes                 |
| Connector API churn / rate limits (esp. X, LinkedIn) | High       | Med      | Universal connectors as fallback; contract tests with fixtures; honest status matrix; LinkedIn shipped as "via Zapier/manual" not native |
| Clustering quality (garbage themes)                  | Med        | High     | Incremental assign + nightly consolidation; human merge/split UI; θ tunable per org                                                      |
| Multi-tenant data leakage                            | Low        | Critical | Repo-layer org scoping + RLS option + cross-tenant integration tests in CI                                                               |
| Single-maintainer bus factor                         | High       | Med      | Boring stack, few processes, exhaustive docs, connector SDK lowers contribution bar                                                      |
| Scope creep (19 connectors × 17 fields × copilot)    | High       | High     | Phased roadmap; MVP gate is the acceptance test in §25, nothing more                                                                     |
| Tradeoff: pgvector over Qdrant                       | —          | —        | Accepts a known ceiling (~10M vecs) to keep ops at one database; adapter makes the swap a config change, not a rewrite                   |
| Tradeoff: TS over Python for "AI product"            | —          | —        | We orchestrate LLM APIs, we don't train models; if heavy ML lands later, it becomes a sidecar service, not a rewrite                     |
| Tradeoff: at-least-once delivery                     | —          | —        | Simpler than exactly-once; idempotency keys make duplicates harmless                                                                     |

---

## Approval Checklist (answer these, then implementation starts)

1. **Stack:** TypeScript/NestJS monorepo (D1) — approve, or prefer Python/FastAPI backend?
2. **MVP connector set** (§25): universal trio + Zendesk/Intercom/Slack/Play/App Store — approve or swap?
3. **Product name:** keep `ai-customer-intelligence-platform` or brand it (e.g. "Signalhouse")?
4. **License:** Apache-2.0 (D7) — approve?
5. **Phase 0+1 scope** (§24) as the first implementation milestone — approve?
