# Writing a Connector

A connector is **one file** implementing the `Connector` interface in
`packages/connectors/src/sdk.ts`. Push-based sources implement `parseWebhook`;
pull-based sources implement `poll` (with a cursor). Both implement `normalize`,
which maps a raw item into the platform-wide common schema.

## Steps

1. Create `packages/connectors/src/<platform>.ts`:

```ts
import { registerConnector, type Connector, type RawItem } from "./sdk";
import type { NormalizedFeedback } from "@acip/core";

export const myConnector: Connector = {
  meta: {
    type: "myplatform",
    displayName: "My Platform",
    auth: "apikey",
    schedule: "*/15 * * * *",
  },
  validateConfig(config) {
    /* zod-check required keys */ return { ok: true };
  },
  async poll(ctx, cursor) {
    // fetch since `cursor`, return { items, nextCursor }
    return { items: [], nextCursor: cursor };
  },
  normalize(raw: RawItem): NormalizedFeedback {
    return { externalId: raw.externalId, source: "myplatform", message: "..." /* … */ };
  },
};
registerConnector(myConnector);
```

2. Export it from `packages/connectors/src/index.ts`.
3. Add a recorded fixture to the `FIXTURES` map in
   `packages/connectors/src/connectors.test.ts` and a case asserting `normalize()`
   satisfies `NormalizedFeedbackSchema`.
4. Document required `config` keys in your PR.

## Guidelines

- **Webhook-first** where the platform supports it (free, instant); poll with a cursor otherwise.
- Credentials live in `config` and are **encrypted at rest** — never log them.
- Return an idempotent `externalId`; the pipeline dedupes on `(org, source, externalId)`
  and on content hash, so re-fetching the same item is safe.
- Keep `normalize` pure and total — no network calls.
- Signed webhooks: add verification in `apps/api/src/webhook-verify.ts` if the platform
  has a signing scheme.

That's it — no pipeline, storage, or AI code to touch. The new source flows through
normalize → dedup → enrich → embed → cluster → score automatically.
