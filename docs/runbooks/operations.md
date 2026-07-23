# Operations Runbook

## Health & metrics

- Liveness: `GET /healthz` (checks DB).
- Metrics: `GET /metrics` (Prometheus) — queue depths, job counts, process metrics.
- Cost: `GET /v1/cost` — today's spend, budget remaining, 30-day totals, per-model.

## Common alerts and responses

### DLQ has failed jobs (`GET /v1/admin/dlq`)

1. Inspect `failedReason` per job.
2. Fix the root cause (bad connector config, provider outage, schema drift).
3. Replay: `POST /v1/admin/dlq/retry { queue, jobId }` — stages are idempotent.

### Queue backing up (enrich depth rising)

- Scale worker replicas (stateless). Raise LLM concurrency if provider limits allow.
- Shift bulk/backfill to off-peak; the reconcile sweeper drains stalled items every 10 min.

### Connector auto-paused

- Cause: `CONNECTOR_MAX_FAILURES` consecutive sync failures (see `audit_log`).
- Fix the credentials/config via `PATCH /v1/connectors/:id` (this resets failures and
  re-activates), then `POST /v1/connectors/:id/sync`.

### LLM budget exhausted (items in `budget_hold`)

- Expected cost control. Raise `LLM_DAILY_BUDGET_USD` or wait for the daily reset;
  the reconcile sweeper re-enqueues held items.

### Redis or Postgres down

- API stays up and returns `degraded` on `/healthz`; ingestion enqueue fails loudly.
- Workers reconnect automatically; on recovery, the reconcile sweeper catches up.

## Backup & restore

- Backup: nightly `pg_dump` to object storage (schema + data). Redis is a cache/queue;
  its loss costs in-flight jobs only, which the reconcile sweeper recovers from Postgres.
- Restore: provision Postgres, `psql < dump.sql`, `pnpm db:migrate` (or `db:push`),
  redeploy. Raw payloads are retained so all enrichment is re-computable.

## Deploy

- Images: `ghcr.io/<repo>:<tag>` built on tag push.
- Order: run `pnpm db:migrate` as a release step _before_ new containers take traffic.
