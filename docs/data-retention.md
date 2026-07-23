# Data Retention & Privacy

## What we store

| Data                   | Location                  | Notes                                  |
| ---------------------- | ------------------------- | -------------------------------------- |
| Raw feedback payload   | `feedback_items.metadata` | Retained so enrichment is reproducible |
| Enrichment + rationale | `enrichments`             | Model + prompt version stamped         |
| Embeddings             | `embeddings`              | Derived; regenerable                   |
| Connector credentials  | `connectors.config`       | AES-256-GCM encrypted at rest          |
| LLM usage ledger       | `llm_calls`               | Tokens + cost, no message content      |
| Audit trail            | `audit_log`               | Admin/config/export actions            |

## PII

- If `PII_REDACTION=true` (default), emails, phone numbers, card numbers, IPs, and
  key-shaped tokens are masked **before** any text is sent to an external LLM.
- Redaction is best-effort regex masking, not a full DLP system.

## Retention policy (configurable)

- Default: feedback and derived data retained indefinitely for trend history.
- Operators should set a retention window per their policy and run a periodic
  deletion job (documented pattern) to drop `feedback_items` older than N days;
  cascades remove enrichments, embeddings, and cluster memberships.

## GDPR / erasure

- Right to erasure: delete the customer's `feedback_items` (cascades to enrichment,
  embeddings, cluster membership). Because recommendations store `evidence_item_ids`,
  re-run the recommendation job afterward to refresh affected opportunities.
- Data residency = wherever you self-host. No data leaves your infrastructure except
  the (optionally redacted) text sent to your chosen LLM provider — or nothing at all
  with `LLM_PROVIDER=mock` or a local Ollama model.
