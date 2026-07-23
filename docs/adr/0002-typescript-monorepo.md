# 2. TypeScript monorepo (NestJS + BullMQ + Next.js)

Date: 2026-07-23 · Status: Accepted

## Context

The product orchestrates LLM API calls and I/O; it does not train models. The
team is small and values one toolchain.

## Decision

One language (TypeScript) across API (NestJS), worker (BullMQ), and web (Next.js),
in a pnpm + Turborepo monorepo with shared `packages/*`.

## Consequences

- Shared types end-to-end (common schema, DTOs) with no serialization drift.
- One CI toolchain, one dependency graph, one review context.
- If heavy ML lands later it becomes a sidecar service (e.g. Python), not a rewrite.
- Rejected: Python/FastAPI backend — better ML libs, but a two-language repo doubles
  the toolchain for a product whose "ML" is API calls.
