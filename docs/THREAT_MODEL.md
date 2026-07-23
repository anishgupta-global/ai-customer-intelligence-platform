# Threat Model

STRIDE-style summary for the AI Customer Intelligence Platform. Kept short and
actionable; updated when the trust boundaries change.

## Assets

- Customer feedback (may contain PII) and derived enrichment/insights
- Connector credentials (Zendesk/Slack/etc. tokens)
- LLM provider API keys
- Org API keys

## Trust boundaries

1. Internet → API (ingestion, dashboard, admin)
2. API/worker → Postgres, Redis
3. Worker → external LLM providers and connector APIs
4. Browser → web → API (server-side proxy holds the key)

## Threats & mitigations

| Threat                 | Vector                                                           | Mitigation                                                                                                                                       |
| ---------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Spoofing               | Forged webhooks poison the dataset that drives product decisions | Per-type HMAC/Slack-signature verification (`webhook-verify.ts`); API-key auth otherwise                                                         |
| Tampering              | Cross-tenant read/write                                          | `org_id` scoping enforced in every query + guard-resolved org; scope enforcement (read/write/admin); Postgres RLS documented as defense-in-depth |
| Repudiation            | "Who changed this?"                                              | Append-only `audit_log` on connector, key, and export actions                                                                                    |
| Information disclosure | Credentials at rest; keys in logs; PII to LLM                    | AES-256-GCM encryption of connector config; keys hashed (SHA-256), never via query string, redacted from logs; PII redaction before LLM calls    |
| Denial of service      | Copilot/LLM cost DoS; request floods                             | Per-identity rate limiting (tighter for copilot); per-org daily LLM budget + kill switch                                                         |
| Elevation of privilege | Low-scope key performs admin action                              | Scope hierarchy (read < write < admin) enforced in `ApiKeyGuard`                                                                                 |
| Prompt injection       | Instructions hidden in feedback text                             | Feedback always framed as untrusted data in prompts; copilot tools are typed/whitelisted (no model-authored SQL)                                 |
| Hallucinated insight   | Fabricated recommendations                                       | Grounding contract: evidence item IDs from real rows; zero-evidence output rejected                                                              |
| Supply chain           | Malicious dependency                                             | Pinned lockfile, Dependabot (npm/actions/docker), `pnpm audit` in review                                                                         |

## Known residual risks (roadmap)

- No SSO/SAML yet (org API keys only) — do not expose the API publicly without keys.
- Regex PII redaction is best-effort, not a DLP system.
- Single Redis/Postgres are SPOFs in the default single-node deployment.
