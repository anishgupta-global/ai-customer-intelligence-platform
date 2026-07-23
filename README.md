# AI Customer Intelligence Platform

**Autonomous customer-feedback intelligence for product teams, powered by Claude.** Feedback flows in from any channel; within seconds each item is understood by **Claude** (intent, sentiment, severity, root cause, revenue risk — with per-field explanations), deduplicated, clustered into themes, scored into ranked opportunities, and turned into **grounded recommendations** with customer evidence attached. Trends fire alerts, weekly digests land in Slack/email, and a copilot answers questions with citations. No CSV uploads, no manual tagging.

[![CI](https://github.com/anishgupta-global/ai-customer-intelligence-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/anishgupta-global/ai-customer-intelligence-platform/actions)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)
![Version](https://img.shields.io/badge/version-1.0.0-blue)

**▶ Live demo:** **https://anishgupta-global.github.io/ai-customer-intelligence-platform/** — the actual dashboard running the mock pipeline over a sample feedback dataset (no signup). Ask the copilot, accept/dismiss recommendations, explore the ranked opportunities. The full app adds Postgres+pgvector, Redis/BullMQ, live connectors, and real Claude enrichment.

```mermaid
flowchart LR
  S[9 connectors + universal webhook] --> A[API] --> Q[(Queue)]
  Q --> P[normalize → dedup → enrich → embed → cluster → score]
  P --> D[(Postgres + pgvector)]
  D --> R[recommendations · alerts · digests · copilot]
  R --> W[Dashboard / Slack / Email / Jira / GitHub]
```

## Features

- **Autonomous ingestion** — a scheduler polls every configured connector on its own cadence; webhook sources push instantly. Cursor checkpointing + content-hash dedup mean crashes never lose or double-count feedback.
- **9 connectors shipped**: Zendesk, Intercom, Slack (events + polling), Apple App Store, Google Play, Reddit, Discord, Typeform, and a **universal webhook** that works with Zapier/Make/n8n → 5,000+ more apps with zero code. A new connector is one module against a small SDK.
- **Explainable AI enrichment, powered by Claude** — one structured Claude call extracts 17 fields per item, each with a one-line rationale. **Claude Haiku 4.5** handles per-item enrichment and **Claude Sonnet 5** does the reasoning (recommendations + copilot); an OpenAI fallback and a **zero-cost mock provider** are also built in, so everything works without API keys.
- **Customer intelligence** — embedding-based clustering (pgvector HNSW), duplicate merging _before_ any LLM spend, configurable weighted opportunity scoring with a full per-signal breakdown.
- **Recommendation engine** — top opportunities become problem → root cause → affected → revenue-at-risk → recommendation → expected impact → confidence. Evidence item IDs are attached from real cluster members, so **citations can never be hallucinated**. One-click export to **GitHub Issues** or **Jira**.
- **Trend detection & alerts** — emerging issues (volume acceleration past a configurable velocity) fire alerts to the dashboard and Slack.
- **Digests** — weekly executive summary (volume, sentiment, top opportunities, proposed actions) to Slack and email, stored for history.
- **PM Copilot** — `POST /v1/copilot/query`: tool-calling agent (semantic search, opportunity ranking, sentiment trends) that answers with **inline citations to feedback IDs**. Grounded mock mode without keys; full reasoning with Claude.
- **Production posture** — encrypted connector credentials (AES-256-GCM), scoped+hashed org API keys, webhook signature verification, per-route rate limiting, helmet headers, PII redaction before LLM calls, per-org LLM budget + `/v1/cost` ledger, audit trail, Prometheus `/metrics` + alert rules, DLQ inspection + one-click replay, reconcile sweeper for durability, Swagger at `/docs`. Lint + unit + contract + **integration** + Docker + AI-eval all gate in CI.

## Quickstart (5 minutes, no API keys needed)

```bash
git clone https://github.com/anishgupta-global/ai-customer-intelligence-platform.git
cd ai-customer-intelligence-platform
cp .env.example .env

docker compose up -d          # postgres (pgvector) + redis
pnpm install
pnpm build
pnpm db:push && pnpm db:seed  # schema + default org
pnpm dev                      # api :4000 · worker · dashboard :3000

# second terminal — ingest 14 realistic sample items:
node scripts/demo.mjs
# generate recommendations + check trends immediately (instead of waiting for the schedule):
curl -X POST http://localhost:4000/v1/admin/jobs/recommend
curl -X POST http://localhost:4000/v1/admin/jobs/trend
```

Open **http://localhost:3000** — sentiment, themes, ranked opportunities, and grounded recommendations (the PayPal-timeout cluster lands on top with aggregated revenue at risk).

Fully containerized alternative: `docker compose --profile app up --build`.

Turn on **Claude** (recommended — real enrichment + the tool-calling copilot) in `.env`:

```
LLM_PROVIDER=anthropic
ANTHROPIC_API_KEY=sk-ant-...
# ANTHROPIC_MODEL=claude-haiku-4-5       # cheap tier — per-item enrichment
# ANTHROPIC_SMART_MODEL=claude-sonnet-5  # smart tier — recommendations + copilot
```

## Connect your feedback

**Universal webhook (works with everything):**

```bash
curl -X POST http://localhost:4000/v1/ingest/webhook/webhook \
  -H "content-type: application/json" \
  -d '{"id":"t-1","source":"intercom","message":"Checkout fails with PayPal timeout","company":{"plan":"enterprise","arr":120000}}'
```

**Native connectors** — create via API (or seed directly), then the scheduler syncs automatically:

```bash
curl -X POST http://localhost:4000/v1/connectors -H "content-type: application/json" \
  -d '{"type":"zendesk","name":"Support","config":{"subdomain":"acme","email":"ops@acme.com","apiToken":"..."}}'
```

| Connector                         | Mode                  |     | Connector                   | Mode                                |
| --------------------------------- | --------------------- | --- | --------------------------- | ----------------------------------- |
| Generic webhook (Zapier/Make/n8n) | ✅ push               |     | Google Play                 | ✅ poll                             |
| Zendesk                           | ✅ poll (incremental) |     | Reddit                      | ✅ poll                             |
| Intercom                          | ✅ poll (search)      |     | Discord                     | ✅ poll                             |
| Slack                             | ✅ push + poll        |     | Typeform                    | ✅ push                             |
| Apple App Store                   | ✅ poll (RSS)         |     | HubSpot / Salesforce / IMAP | 🔜 roadmap (works today via Zapier) |

## API

Swagger UI at **`/docs`**. Highlights:

| Endpoint                                                                        | Purpose                                                      |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `POST /v1/ingest/items` · `POST /v1/ingest/webhook/:type`                       | Ingestion (batch / universal webhook)                        |
| `GET /v1/items` · `/v1/clusters` · `/v1/opportunities`                          | Feedback, themes, ranked opportunities                       |
| `GET /v1/recommendations` · `PATCH /:id` · `POST /:id/export`                   | Recommendations, accept/dismiss, export to GitHub/Jira       |
| `POST /v1/copilot/query`                                                        | Natural-language Q&A with citations                          |
| `GET /v1/alerts` · `GET /v1/trends`                                             | Emerging issues, sentiment over time                         |
| `GET /v1/cost`                                                                  | LLM spend: today, budget remaining, per-model, 30-day totals |
| `CRUD /v1/connectors` · `POST /:id/sync` · `GET /:id/runs`                      | Connector management                                         |
| `POST /v1/auth/keys` · `GET` · `DELETE /:id`                                    | Org API keys (hashed at rest)                                |
| `GET /v1/admin/dlq` · `POST /v1/admin/dlq/retry` · `POST /v1/admin/jobs/:queue` | Dead-letter replay, manual job triggers                      |
| `GET /healthz` · `GET /metrics`                                                 | Liveness, Prometheus metrics                                 |

**Auth:** create a key with `POST /v1/auth/keys`, then send `Authorization: Bearer <key>` (or `x-api-key`, or `?key=` for webhook sources that can't set headers). Keys are stored as SHA-256 hashes and scope every query to their org. With no keys configured the instance runs in open demo mode.

## Automation schedule

| Job             | Default cadence | Does                                                   |
| --------------- | --------------- | ------------------------------------------------------ |
| Connector sync  | every 5 min     | Poll active connectors, checkpoint cursors             |
| Trend detection | hourly          | Fire emerging-issue alerts (velocity threshold)        |
| Recommendations | every 6 h       | Regenerate for top-N opportunities with fresh evidence |
| Digest          | Mon 08:00       | Executive summary → Slack + email                      |

All configurable via env; all triggerable on demand via `POST /v1/admin/jobs/:queue`.

## How scoring works

`score = Σ wᵢ · normalized(signalᵢ)` over frequency, trend velocity, revenue at risk, severity, urgency, confidence, business impact, segment weight. Weights are per-org (`scoring_configs`); every score stores its full per-signal breakdown. Pure arithmetic — no LLM, no cost, fully inspectable.

## Cost design

| Lever                                            | Effect                                        |
| ------------------------------------------------ | --------------------------------------------- |
| Content-hash dedup **before** the LLM            | duplicates never cost tokens                  |
| One structured call for all 17 fields            | ~94% cheaper than per-field calls             |
| Static system prompt → provider prompt caching   | ~85% cheaper input tokens                     |
| Cheap tier per item, smart tier only per cluster | reasoning cost scales with themes, not volume |
| Local hash embeddings by default                 | $0                                            |
| Scoring & clustering = SQL + arithmetic          | $0                                            |
| `LLM_PROVIDER=mock`                              | entire platform runs at exactly $0            |

## Project structure

```
apps/        api (NestJS REST + Swagger + metrics) · worker (pipeline + scheduler) · web (Next.js dashboard)
packages/    core (domain + scoring) · db (Drizzle + pgvector) · ai (LLM adapter, prompts, embeddings)
             connectors (SDK + 9 integrations + contract tests) · shared (env, queues, logging)
docs/        architecture.md · IMPLEMENTATION_PLAN.md (full 30-section design)
```

## Verified quality

- Unit + contract tests (crypto, scoring engine, enrichment, embeddings, all 9 connectors against recorded fixtures)
- Integration tests exercising the full pipeline against real Postgres + Redis (mock LLM, offline)
- AI enrichment eval against a labeled golden set — gates prompt changes in CI
- Lint (ESLint) + format (Prettier) + full typecheck + production builds (incl. Next.js)
- Docker image build validated in CI; released to GHCR on tag
- Pipeline stages idempotent, retried 5× with backoff, DLQ + replay, reconcile sweeper

## Documentation

[Architecture](docs/architecture.md) · [ADRs](docs/adr) · [Threat model](docs/THREAT_MODEL.md) · [Operations runbook](docs/runbooks/operations.md) · [Cost model](docs/costs.md) · [Data retention & GDPR](docs/data-retention.md) · [API versioning](docs/api-versioning.md) · [Writing a connector](docs/connectors.md) · [Full 30-section plan](IMPLEMENTATION_PLAN.md)

## Roadmap

SSO/SAML & RBAC UI · native HubSpot/Salesforce/IMAP connectors · streaming copilot (SSE) · Qdrant adapter for >10M vectors · table partitioning · Terraform modules · closed-loop scoring (accept/dismiss feedback tunes weights). Full design in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).

## License

[Apache-2.0](LICENSE) — see [CONTRIBUTING.md](CONTRIBUTING.md) to add a connector (it's one file).
