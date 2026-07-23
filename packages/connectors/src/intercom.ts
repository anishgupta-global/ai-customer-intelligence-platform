import { z } from "zod";
import type { NormalizedFeedback } from "@acip/core";
import { registerConnector, type Connector, type ConnectorContext, type RawItem } from "./sdk";

const Config = z.object({ accessToken: z.string().min(1) });

const Conversation = z
  .object({
    id: z.string(),
    created_at: z.number().optional(),
    updated_at: z.number().optional(),
    source: z
      .object({
        subject: z.string().nullish(),
        body: z.string().nullish(),
        author: z
          .object({ name: z.string().nullish(), email: z.string().nullish() })
          .nullish(),
      })
      .optional(),
  })
  .passthrough();

const stripHtml = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

/** Intercom conversations via the search API (cursor = last updated_at). */
export const intercomConnector: Connector = {
  meta: { type: "intercom", displayName: "Intercom", auth: "apikey", schedule: "*/15 * * * *" },

  validateConfig(config) {
    const r = Config.safeParse(config);
    return r.success ? { ok: true } : { ok: false, errors: r.error.issues.map((i) => i.message) };
  },

  async poll(ctx: ConnectorContext, cursor: unknown) {
    const cfg = Config.parse(ctx.config);
    const since = typeof cursor === "number" ? cursor : 0;
    const res = await fetch("https://api.intercom.io/conversations/search", {
      method: "POST",
      headers: {
        authorization: `Bearer ${cfg.accessToken}`,
        "content-type": "application/json",
        "Intercom-Version": "2.11",
      },
      body: JSON.stringify({
        query: { field: "updated_at", operator: ">", value: since },
        pagination: { per_page: 100 },
      }),
    });
    if (!res.ok) throw new Error(`intercom ${res.status}: ${await res.text()}`);
    const data = (await res.json()) as { conversations?: unknown[] };
    let maxUpdated = since;
    const items: RawItem[] = (data.conversations ?? [])
      .map((c) => Conversation.safeParse(c))
      .filter((r) => r.success && r.data.source?.body)
      .map((r) => {
        const c = (r as { data: z.infer<typeof Conversation> }).data;
        maxUpdated = Math.max(maxUpdated, c.updated_at ?? 0);
        return {
          externalId: c.id,
          payload: c,
          ts: c.created_at ? new Date(c.created_at * 1000).toISOString() : undefined,
        };
      });
    return { items, nextCursor: maxUpdated };
  },

  normalize(raw: RawItem): NormalizedFeedback {
    const c = Conversation.parse(raw.payload);
    return {
      externalId: raw.externalId,
      source: "intercom",
      channel: "conversation",
      ts: raw.ts,
      customer: c.source?.author
        ? { name: c.source.author.name ?? undefined, email: c.source.author.email ?? undefined }
        : undefined,
      message: [c.source?.subject, stripHtml(c.source?.body ?? "")].filter(Boolean).join("\n\n"),
    };
  },
};

registerConnector(intercomConnector);
