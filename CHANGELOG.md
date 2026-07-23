# Changelog

## 1.0.0 — 2026-07-23

First complete release — the full platform in one drop.

### Added
- **Connectors (9):** Zendesk (incremental export), Intercom (search API), Slack (Events API + polling), Apple App Store (RSS), Google Play (androidpublisher), Reddit, Discord, Typeform, universal webhook (Zapier/Make/n8n-compatible). Connector SDK with per-connector contract tests.
- **Autonomous sync scheduler:** polls active connectors every 5 min (configurable), cursor checkpointing, per-run history (`connector_runs`), manual trigger endpoint.
- **Recommendation engine:** grounded problem/root-cause/impact/recommendation generation per top opportunity; evidence item IDs attached from real cluster members (citations cannot be hallucinated); accept/dismiss workflow.
- **Exports:** recommendations → GitHub Issues / Jira (with customer evidence quotes).
- **Trend detection:** hourly emerging-issue alerts on volume acceleration, Slack notification.
- **Digests:** weekly executive summary to Slack + email (nodemailer), stored history.
- **PM Copilot:** `POST /v1/copilot/query` — tool-calling agent (semantic search, opportunities, sentiment trends) with inline citations; Claude smart-tier or grounded mock mode.
- **Auth & tenancy:** hashed org API keys (`POST /v1/auth/keys`), org scoping on every query, open demo mode when unconfigured.
- **Ops:** Prometheus `/metrics` (queue depths + process), DLQ list/replay, manual job triggers, Swagger at `/docs`.
- **Deployment:** single Docker image for api/worker/web, compose `--profile app`, image build validated in CI.

### v0.1.0 (superseded)
- Monorepo foundation, end-to-end pipeline (normalize → dedup → enrich → embed → cluster → score), dashboard v1, mock/Anthropic/OpenAI LLM adapter, pgvector clustering, explainable scoring.
