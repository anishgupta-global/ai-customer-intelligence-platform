# Changelog

## 1.0.0 — 2026-07-23

First complete release — the full platform in one drop, hardened against an
independent production-readiness audit.

### Security & reliability (audit response)

- **Connector credentials encrypted at rest** (AES-256-GCM); secret-bearing connectors
  refuse to be created without `ENCRYPTION_KEY`.
- **API-key scopes enforced** (read < write < admin); keys hashed (SHA-256) and accepted
  via header only — never a query string.
- **Webhook signature verification** (generic HMAC + Slack signing) with replay protection.
- **Rate limiting** on all routes (tighter for the copilot LLM endpoint).
- **helmet** security headers; graceful API shutdown.
- **Reconcile sweeper** re-enqueues stalled items (durability backstop → effectively
  exactly-once); **score-job debounce** removes rescore storms.
- **Connector auto-pause** after repeated failures, surfaced in the audit log.
- **Append-only audit trail** for connector/key/export actions.

### AI cost & quality

- **LLM usage ledger** (`llm_calls`) + `/v1/cost` dashboard; **per-org daily budget**
  with hard kill switch.
- **PII redaction** before any text leaves for an external LLM.
- **Golden-set eval harness** (`pnpm eval`) gating enrichment accuracy in CI.
- **Nightly cluster consolidation** (re-title, prune) so a theme isn't frozen to its
  first item; language detection populated.

### DevEx / OSS / ops

- ESLint + Prettier + lint/format CI; **integration tests** (real Postgres+Redis, mock LLM);
  Docker image build in CI; **release workflow** publishing to GHCR on tag.
- Committed-migration flow (`db:generate` / `db:migrate`) alongside `db:push` for dev.
- Dashboard is now interactive: **PM copilot box** and **accept/dismiss** on recommendations
  (via a server-side proxy that keeps the API key off the browser).
- Community files (CoC, issue/PR templates, CODEOWNERS, Dependabot), ADRs, threat model,
  runbook, data-retention & API-versioning docs, devcontainer, Prometheus alert rules,
  multi-stage prod-pruned non-root Docker image.

### Original 1.0 scope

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
