# AI Customer Intelligence Platform

**Autonomous customer-feedback intelligence for product teams.** Feedback flows in from any channel; within seconds each item is understood by AI (intent, sentiment, severity, root cause, revenue risk — with per-field explanations), deduplicated, clustered into themes, and scored into a ranked list of product opportunities. No CSV uploads, no manual tagging.

[![CI](https://github.com/anishgupta-global/ai-customer-intelligence-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/anishgupta-global/ai-customer-intelligence-platform/actions)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)
![Status](https://img.shields.io/badge/status-v0.1_alpha-orange)

## What it does

- **Ingests continuously** — universal webhook endpoint (works with Zapier/Make/n8n → 5,000+ apps), plus a modular connector SDK where a new native integration is one file.
- **Understands with AI** — one structured LLM call extracts 17 fields per item (intent, sentiment, emotion, urgency, topic, feature, journey stage, segment, severity, root cause, competitor mention, product area, category, business impact, revenue risk, labels, confidence) with a one-line rationale per field. Runs on Claude, OpenAI, or a **zero-cost mock provider** so you can try everything without API keys.
- **Thinks like a PM** — similar feedback is clustered via embeddings (pgvector), duplicates are merged before any LLM spend, and each theme gets an explainable, weight-configurable 0–100 opportunity score with revenue-at-risk.

```mermaid
flowchart LR
  S[Any source] --> A[API] --> Q[(Queue)] --> P[normalize → enrich → embed → cluster → score] --> D[(Postgres + pgvector)] --> W[Dashboard]
```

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

# in a second terminal — ingest 14 realistic sample items:
node scripts/demo.mjs
```

Open **http://localhost:3000** — you'll see sentiment, themes, and a ranked opportunity table (the PayPal-timeout cluster should be #1, with revenue at risk aggregated from the affected accounts).

To use real AI enrichment, set in `.env`:

```
LLM_PROVIDER=anthropic
ANTHROPIC_API_KEY=sk-ant-...
```

## Connect your feedback

**Universal (works today, zero code):** POST JSON to the webhook endpoint from anything — Zapier, Make, n8n, or your own backend:

```bash
curl -X POST http://localhost:4000/v1/ingest/webhook/webhook \
  -H "content-type: application/json" \
  -d '{"id":"t-1","source":"intercom","message":"Checkout fails with PayPal timeout","company":{"plan":"enterprise","arr":120000}}'
```

Batch ingestion: `POST /v1/ingest/items` with `{ "items": [ ...common schema... ] }`.

**Native connectors (roadmap status):**

| Connector | Status | | Connector | Status |
|---|---|---|---|---|
| Generic webhook | ✅ shipped | | HubSpot | 🔜 wave 2 |
| Zapier/Make/n8n via webhook | ✅ shipped | | Jira / Notion | 🔜 wave 2 |
| Zendesk | 🔜 wave 1 | | Reddit / Discord | 🔜 wave 2 |
| Intercom | 🔜 wave 1 | | Salesforce | 🔜 wave 3 |
| Slack | 🔜 wave 1 | | X/Twitter | 🔜 wave 3 |
| App Store / Google Play | 🔜 wave 1 | | Call transcripts | 🔜 wave 3 |
| Email-in (IMAP) | 🔜 wave 1 | | LinkedIn (via Zapier) | ✅ works today |

Adding one is a single module — see [CONTRIBUTING.md](CONTRIBUTING.md).

## API

| Endpoint | Purpose |
|---|---|
| `POST /v1/ingest/items` | Batch ingestion (common schema) |
| `POST /v1/ingest/webhook/:type` | Universal inbound webhook |
| `GET /v1/items` · `GET /v1/items/:id` | Feedback + full enrichment & rationale |
| `GET /v1/clusters` | Themes with size and recency |
| `GET /v1/opportunities` | Ranked opportunities with score breakdown |
| `GET /v1/dashboard/summary` | One-call executive summary |
| `GET /healthz` | Liveness + DB check |

Set `API_KEY` in `.env` to require `Authorization: Bearer <key>` on all `/v1` routes.

## How scoring works

`score = Σ wᵢ · normalized(signalᵢ)` over frequency, trend velocity, revenue at risk, severity, urgency, confidence, business impact, and segment weight. Weights live in the `scoring_configs` table (per-org, editable); every score stores its full per-signal breakdown so any ranking is inspectable. No LLM involved — scoring is pure, cheap arithmetic.

## Cost design

| Lever | Effect |
|---|---|
| Content-hash dedup **before** the LLM | duplicate items never cost tokens |
| One structured call for all 17 fields | vs per-field calls: ~94% cheaper |
| Static system prompt → provider prompt caching | ~85% cheaper input tokens |
| Local hash embeddings by default | $0 (switch to `openai` per env) |
| Scoring & clustering = SQL + arithmetic | $0 |
| `LLM_PROVIDER=mock` | full pipeline runs at exactly $0 |

## Project structure

```
apps/        api (NestJS) · worker (BullMQ pipeline) · web (Next.js dashboard)
packages/    core (domain + scoring) · db (Drizzle + pgvector) · ai (LLM/embeddings)
             connectors (SDK + implementations) · shared (env, queues, logging)
docs/        architecture.md · IMPLEMENTATION_PLAN.md (full 30-section design)
```

## Status & roadmap

This is **v0.1 (alpha)** — the working end-to-end vertical slice: ingestion → enrichment → clustering → scoring → dashboard, single-tenant. The full architecture (30 sections: multi-tenant auth, recommendations engine, PM copilot, digests, Jira/GitHub export, monitoring, scaling path) is designed in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).

Next milestones: **Phase 1** native connectors wave 1 + Slack/email digests → **Phase 2** recommendation engine + trend/regression detection → **Phase 3** PM copilot (tool-calling, citations) → **Phase 4** scale & enterprise (SSO, Qdrant adapter, partitioning).

## License

[Apache-2.0](LICENSE)
