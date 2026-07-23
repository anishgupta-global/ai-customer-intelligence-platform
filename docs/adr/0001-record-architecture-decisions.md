# 1. Record architecture decisions

Date: 2026-07-23 · Status: Accepted

## Context

The project makes several non-obvious architectural choices (single database as
vector store, queue over streaming platform, tiered LLM usage). Reviewers and
contributors need to understand _why_, not just _what_.

## Decision

We keep lightweight Architecture Decision Records (ADRs) in `docs/adr/`, one file
per significant decision, using the Nygard format (Context / Decision /
Consequences). Superseded ADRs are marked, not deleted.

## Consequences

- Onboarding is faster; debates aren't re-litigated.
- Each ADR is a small maintenance cost, paid only for significant decisions.
