import { z } from "zod";
import type { NormalizedFeedback } from "@acip/core";
import { registerConnector, type Connector, type ConnectorContext, type RawItem } from "./sdk";

const Config = z.object({
  subdomain: z.string().min(1),
  email: z.string().email(),
  apiToken: z.string().min(1),
});

const Ticket = z
  .object({
    id: z.number(),
    subject: z.string().nullish(),
    description: z.string().nullish(),
    created_at: z.string().optional(),
    status: z.string().optional(),
    priority: z.string().nullish(),
    via: z.object({ channel: z.string().optional() }).optional(),
    requester_id: z.number().optional(),
    organization_id: z.number().nullish(),
  })
  .passthrough();

/**
 * Zendesk tickets via the incremental export API (cursor = end_time).
 * https://developer.zendesk.com/api-reference/ticketing/ticket-management/incremental_exports/
 */
export const zendeskConnector: Connector = {
  meta: { type: "zendesk", displayName: "Zendesk", auth: "apikey", schedule: "*/15 * * * *" },

  validateConfig(config) {
    const r = Config.safeParse(config);
    return r.success ? { ok: true } : { ok: false, errors: r.error.issues.map((i) => i.message) };
  },

  async poll(ctx: ConnectorContext, cursor: unknown) {
    const cfg = Config.parse(ctx.config);
    const startTime = typeof cursor === "number" ? cursor : 0;
    const auth = Buffer.from(`${cfg.email}/token:${cfg.apiToken}`).toString("base64");
    const res = await fetch(
      `https://${cfg.subdomain}.zendesk.com/api/v2/incremental/tickets.json?start_time=${startTime}`,
      { headers: { authorization: `Basic ${auth}` } },
    );
    if (!res.ok) throw new Error(`zendesk ${res.status}: ${await res.text()}`);
    const data = (await res.json()) as { tickets?: unknown[]; end_time?: number };
    const items: RawItem[] = (data.tickets ?? [])
      .map((t) => Ticket.safeParse(t))
      .filter((r) => r.success && (r.data.description || r.data.subject))
      .map((r) => {
        const t = (r as { data: z.infer<typeof Ticket> }).data;
        return { externalId: String(t.id), payload: t, ts: t.created_at };
      });
    return { items, nextCursor: data.end_time ?? startTime };
  },

  normalize(raw: RawItem): NormalizedFeedback {
    const t = Ticket.parse(raw.payload);
    return {
      externalId: raw.externalId,
      source: "zendesk",
      channel: t.via?.channel ?? "ticket",
      ts: raw.ts,
      customer: t.requester_id ? { id: String(t.requester_id) } : undefined,
      company: t.organization_id ? { id: String(t.organization_id) } : undefined,
      message: [t.subject, t.description].filter(Boolean).join("\n\n"),
      metadata: { status: t.status, priority: t.priority ?? undefined },
    };
  },
};

registerConnector(zendeskConnector);
