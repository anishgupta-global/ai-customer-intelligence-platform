# 3. pgvector over a dedicated vector database

Date: 2026-07-23 · Status: Accepted

## Context

Feedback clustering and copilot search need vector similarity. Options: pgvector
inside the existing Postgres, or a dedicated store (Qdrant, Weaviate, Pinecone).

## Decision

Use pgvector with HNSW indexes in the primary Postgres. Access sits behind the
embedding/vector access in `packages/ai` + `packages/db` so the store can be
swapped without touching pipeline logic.

## Consequences

- Zero extra infrastructure; one database is system-of-record _and_ vector index.
- Transactional consistency between rows and their embeddings.
- Known ceiling ~5–10M vectors before a dedicated store wins; documented as a swap,
  not a rewrite (see Scaling in the implementation plan).
- Rejected for now: Qdrant — better at 50M+ vectors, unjustified operational cost today.
