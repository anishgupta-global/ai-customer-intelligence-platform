# 4. BullMQ on Redis over Kafka

Date: 2026-07-23 · Status: Accepted

## Context

The pipeline is event-driven (normalize → enrich → embed → cluster → score) and
needs retries, dead-lettering, scheduled jobs, and back-pressure.

## Decision

Use BullMQ on Redis. Redis is already required for caching and rate limiting.
Queue names and helpers live in `packages/shared` behind a thin interface.

## Consequences

- Retries, exponential backoff, DLQ, repeatable (cron) jobs, and job dedup for free.
- No second piece of stateful infrastructure to operate.
- Durability backstop: a reconcile sweeper re-enqueues items that stalled after their
  DB row was written, making at-least-once effectively exactly-once with idempotent stages.
- Rejected: Kafka — real streaming semantics, heavy ops cost, unjustified below ~1k events/s.
  The queue interface leaves that door open.
