# Contributing

Thanks for your interest! The easiest and most valuable contribution is a **new connector** — the SDK was designed so one platform integration is one module.

## Setup

```bash
git clone <repo>
cd ai-customer-intelligence-platform
cp .env.example .env
docker compose up -d          # postgres (pgvector) + redis
pnpm install
pnpm build                    # builds workspace packages
pnpm db:push && pnpm db:seed  # schema + default org
pnpm dev                      # api :4000, worker, web :3000
node scripts/demo.mjs         # ingest sample feedback
```

## Writing a connector

1. Create `packages/connectors/src/<platform>.ts` implementing the `Connector` interface from `packages/connectors/src/sdk.ts` (push-based sources implement `parseWebhook`, pull-based ones `poll` + cursor).
2. Call `registerConnector(...)` and export it from `packages/connectors/src/index.ts`.
3. Add a recorded fixture to the `FIXTURES` map in `packages/connectors/src/connectors.test.ts` and a case asserting `normalize()` output matches the common schema.
4. Document required config in the PR description.

See [docs/connectors.md](docs/connectors.md) for a full walkthrough.

## Definition of Done

- Conventional commits (`feat:`, `fix:`, `docs:`…).
- `pnpm build && pnpm typecheck && pnpm lint && pnpm test` all pass.
- `pnpm format` applied (Prettier).
- New/changed behavior has tests; connectors add a fixture + `normalize()` contract test.
- No secrets in code, fixtures, or tests — ever.
- Enrichment prompt changes keep the JSON contract in `packages/ai/src/schema.ts` intact
  (or bump `ENRICH_PROMPT_VERSION`) and keep `pnpm eval` above threshold.
- Docs updated when behavior or config changes.

## Reporting bugs / requesting features

Open a GitHub issue with reproduction steps or a clear use case.
