# Cost Model

The platform is engineered so LLM spend scales with **distinct themes**, not raw
feedback volume, and so it can run at exactly $0 for evaluation.

## Levers (all implemented)

| Lever                                          | Effect                       | Where                                 |
| ---------------------------------------------- | ---------------------------- | ------------------------------------- |
| Content-hash dedup before the LLM              | duplicates never cost tokens | `pipeline.ts` normalize               |
| One structured call for all 17 fields          | ~94% cheaper than per-field  | `enrich.ts`                           |
| Static system prompt → provider prompt caching | ~85% cheaper input tokens    | `llm.ts` (Anthropic cache_control)    |
| Cheap tier per item, smart tier per cluster    | reasoning scales with themes | `llm.ts` tiers                        |
| Local hash embeddings by default               | $0                           | `embed.ts`                            |
| Scoring & clustering = SQL + arithmetic        | $0                           | `scoring.ts`, `pipeline.ts`           |
| Per-org daily budget + kill switch             | hard ceiling                 | `LLM_DAILY_BUDGET_USD`, `pipeline.ts` |
| Usage ledger + `/v1/cost`                      | visibility                   | `llm_calls`, `cost.controller.ts`     |
| `LLM_PROVIDER=mock`                            | entire platform at $0        | everywhere                            |

## Rough estimate (defaults, Anthropic Haiku tier)

- Enrichment ≈ $0.0006–0.002 per _unique_ item (one call, cached prompt).
- Recommendations/copilot use the smart tier but run per cluster/query, not per item.
- 100k items/month ≈ **$60–200 LLM** + one small VM.

Set `LLM_DAILY_BUDGET_USD` to cap spend; enrichment pauses (items enter
`budget_hold`) and resumes automatically the next day or when the budget is raised.
Track actuals at `GET /v1/cost`.
