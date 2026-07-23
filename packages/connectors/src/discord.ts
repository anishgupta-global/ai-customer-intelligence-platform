import { z } from "zod";
import type { NormalizedFeedback } from "@acip/core";
import { registerConnector, type Connector, type ConnectorContext, type RawItem } from "./sdk";

const Config = z.object({
  botToken: z.string().min(1),
  channelId: z.string().min(1),
});

const Message = z
  .object({
    id: z.string(),
    content: z.string().optional(),
    timestamp: z.string().optional(),
    channel_id: z.string().optional(),
    author: z
      .object({
        id: z.string().optional(),
        username: z.string().optional(),
        bot: z.boolean().optional(),
      })
      .optional(),
  })
  .passthrough();

/** Discord channel messages via the bot REST API (cursor = last message id). */
export const discordConnector: Connector = {
  meta: { type: "discord", displayName: "Discord", auth: "apikey", schedule: "*/10 * * * *" },

  validateConfig(config) {
    const r = Config.safeParse(config);
    return r.success ? { ok: true } : { ok: false, errors: r.error.issues.map((i) => i.message) };
  },

  async poll(ctx: ConnectorContext, cursor: unknown) {
    const cfg = Config.parse(ctx.config);
    const params = new URLSearchParams({ limit: "100" });
    if (typeof cursor === "string" && cursor) params.set("after", cursor);
    const res = await fetch(
      `https://discord.com/api/v10/channels/${cfg.channelId}/messages?${params}`,
      { headers: { authorization: `Bot ${cfg.botToken}` } },
    );
    if (!res.ok) throw new Error(`discord ${res.status}: ${await res.text()}`);
    const data = (await res.json()) as unknown[];
    let newest = typeof cursor === "string" ? cursor : "0";
    const items: RawItem[] = data
      .map((m) => Message.safeParse(m))
      .filter((r) => r.success && !!r.data.content && !r.data.author?.bot)
      .map((r) => {
        const m = (r as { data: z.infer<typeof Message> }).data;
        if (BigInt(m.id) > BigInt(newest || "0")) newest = m.id;
        return { externalId: m.id, payload: m, ts: m.timestamp };
      });
    return { items, nextCursor: newest };
  },

  normalize(raw: RawItem): NormalizedFeedback {
    const m = Message.parse(raw.payload);
    return {
      externalId: raw.externalId,
      source: "discord",
      channel: m.channel_id,
      ts: raw.ts,
      customer: m.author ? { id: m.author.id, name: m.author.username } : undefined,
      message: m.content ?? "",
    };
  },
};

registerConnector(discordConnector);
