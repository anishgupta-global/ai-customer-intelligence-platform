import { createHash } from "node:crypto";
import { z } from "zod";
import type { NormalizedFeedback } from "@acip/core";
import { registerConnector, type Connector, type RawItem } from "./sdk";

/**
 * Generic inbound-webhook connector — the universal adapter. Anything that can
 * POST JSON (Zapier, Make, n8n, custom scripts, most SaaS webhook settings)
 * can feed the platform through this connector with zero custom code.
 *
 * Accepts either a single object or { items: [...] }. Common field aliases
 * (message/text/body/content/comment) are mapped automatically.
 */
const LoosePayload = z
  .object({
    id: z.union([z.string(), z.number()]).optional(),
    message: z.string().optional(),
    text: z.string().optional(),
    body: z.string().optional(),
    content: z.string().optional(),
    comment: z.string().optional(),
    source: z.string().optional(),
    channel: z.string().optional(),
    timestamp: z.string().optional(),
    ts: z.string().optional(),
    created_at: z.string().optional(),
    language: z.string().optional(),
    customer: z.record(z.unknown()).optional(),
    company: z.record(z.unknown()).optional(),
    plan: z.string().optional(),
    region: z.string().optional(),
    journey_stage: z.string().optional(),
    product_version: z.string().optional(),
  })
  .passthrough();

function messageOf(p: z.infer<typeof LoosePayload>): string | undefined {
  return p.message ?? p.text ?? p.body ?? p.content ?? p.comment;
}

export const webhookConnector: Connector = {
  meta: { type: "webhook", displayName: "Generic Webhook", auth: "webhook" },

  validateConfig() {
    return { ok: true };
  },

  parseWebhook(body: unknown): RawItem[] {
    const list = Array.isArray((body as { items?: unknown[] })?.items)
      ? ((body as { items: unknown[] }).items)
      : [body];
    return list
      .map((payload): RawItem | null => {
        const parsed = LoosePayload.safeParse(payload);
        if (!parsed.success || !messageOf(parsed.data)) return null;
        const p = parsed.data;
        const externalId =
          p.id !== undefined
            ? String(p.id)
            : createHash("sha256").update(JSON.stringify(payload)).digest("hex").slice(0, 24);
        return { externalId, payload, ts: p.timestamp ?? p.ts ?? p.created_at };
      })
      .filter((r): r is RawItem => r !== null);
  },

  normalize(raw: RawItem): NormalizedFeedback {
    const p = LoosePayload.parse(raw.payload);
    return {
      externalId: raw.externalId,
      source: p.source ?? "webhook",
      channel: p.channel,
      ts: raw.ts,
      language: p.language,
      customer: p.customer as NormalizedFeedback["customer"],
      company: p.company as NormalizedFeedback["company"],
      plan: p.plan,
      region: p.region,
      journeyStage: p.journey_stage,
      productVersion: p.product_version,
      message: messageOf(p) as string,
      metadata: { raw: raw.payload },
    };
  },
};

registerConnector(webhookConnector);
