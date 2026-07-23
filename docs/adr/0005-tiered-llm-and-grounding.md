# 5. Tiered LLM usage and mandatory grounding

Date: 2026-07-23 · Status: Accepted

## Context

LLM cost scales with feedback volume, and AI insight is only trustworthy if it is
traceable. Both must be engineered, not hoped for.

## Decision

- **Tiering:** a cheap model does per-item enrichment (one structured call, all 17
  fields); a smart model does per-_cluster_ reasoning (recommendations, copilot).
- **Cost controls:** content-hash dedup before any call, prompt caching, per-org
  daily budget with a hard kill switch, and a `llm_calls` ledger powering `/v1/cost`.
- **Grounding:** every recommendation stores `evidence_item_ids` taken from real
  cluster members; the copilot must cite item IDs. Claims without evidence are rejected.
- **Provider independence:** `mock | anthropic | openai` behind one adapter; mock runs
  the whole platform at $0 and powers the offline eval that gates prompt changes.

## Consequences

- Reasoning cost scales with number of themes, not raw volume.
- Insights are auditable; hallucinated citations are structurally impossible.
- A quality bar exists (golden-set eval) that CI enforces on prompt edits.
