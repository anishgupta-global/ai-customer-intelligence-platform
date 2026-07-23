import { z } from "zod";
import type { NormalizedFeedback } from "@acip/core";
import { registerConnector, type Connector, type ConnectorContext, type RawItem } from "./sdk";

const Config = z.object({
  botToken: z.string().min(1),
  channelId: z.string().min(1),
});

const Message = z
  .object({
    type: z.string().optional(),
    subtype: z.string().optional(),
    text: z.string().optional(),
    user: z.string().optional(),
    bot_id: z.string().optional(),
    ts: z.string(),
    channel: z.string().optional(),
  })
  .passthrough();

const Event = z
  .object({
    type: z.string(),
    event: Message.optional(),
  })
  .passthrough();

const toIso = (slackTs: string) => new Date(Number(slackTs) * 1000).toISOString();

/**
 * Slack: push via Events API (message events) and pull via conversations.history.
 * The Events API `url_verification` challenge is answered by the API layer.
 */
export const slackConnector: Connector = {
  meta: { type: "slack", displayName: "Slack", auth: "oauth2", schedule: "*/10 * * * *" },

  validateConfig(config) {
    const r = Config.safeParse(config);
    return r.success ? { ok: true } : { ok: false, errors: r.error.issues.map((i) => i.message) };
  },

  parseWebhook(body: unknown): RawItem[] {
    const parsed = Event.safeParse(body);
    if (!parsed.success || parsed.data.type !== "event_callback") return [];
    const ev = parsed.data.event;
    if (!ev || ev.type !== "message" || ev.subtype || ev.bot_id || !ev.text) return [];
    return [
      {
        externalId: `${ev.channel ?? "unknown"}:${ev.ts}`,
        payload: ev,
        ts: toIso(ev.ts),
      },
    ];
  },

  async poll(ctx: ConnectorContext, cursor: unknown) {
    const cfg = Config.parse(ctx.config);
    const oldest = typeof cursor === "string" ? cursor : "0";
    const params = new URLSearchParams({ channel: cfg.channelId, oldest, limit: "100" });
    const res = await fetch(`https://slack.com/api/conversations.history?${params}`, {
      headers: { authorization: `Bearer ${cfg.botToken}` },
    });
    if (!res.ok) throw new Error(`slack ${res.status}: ${await res.text()}`);
    const data = (await res.json()) as { ok: boolean; error?: string; messages?: unknown[] };
    if (!data.ok) throw new Error(`slack API error: ${data.error}`);
    let newest = oldest;
    const items: RawItem[] = (data.messages ?? [])
      .map((m) => Message.safeParse(m))
      .filter((r) => r.success && !r.data.subtype && !r.data.bot_id && !!r.data.text)
      .map((r) => {
        const m = (r as { data: z.infer<typeof Message> }).data;
        if (Number(m.ts) > Number(newest)) newest = m.ts;
        return {
          externalId: `${cfg.channelId}:${m.ts}`,
          payload: { ...m, channel: cfg.channelId },
          ts: toIso(m.ts),
        };
      });
    return { items, nextCursor: newest };
  },

  normalize(raw: RawItem): NormalizedFeedback {
    const m = Message.parse(raw.payload);
    return {
      externalId: raw.externalId,
      source: "slack",
      channel: m.channel,
      ts: raw.ts,
      customer: m.user ? { id: m.user } : undefined,
      message: m.text ?? "",
    };
  },
};

registerConnector(slackConnector);
