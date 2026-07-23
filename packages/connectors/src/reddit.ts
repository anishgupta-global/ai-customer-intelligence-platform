import { z } from "zod";
import type { NormalizedFeedback } from "@acip/core";
import { registerConnector, type Connector, type ConnectorContext, type RawItem } from "./sdk";

const Config = z.object({ subreddit: z.string().min(1) });

const Post = z
  .object({
    name: z.string(),
    title: z.string().optional(),
    selftext: z.string().optional(),
    author: z.string().optional(),
    created_utc: z.number().optional(),
    permalink: z.string().optional(),
  })
  .passthrough();

/** Reddit posts via the public JSON listing — no auth. External-id dedup absorbs re-fetches. */
export const redditConnector: Connector = {
  meta: { type: "reddit", displayName: "Reddit", auth: "none", schedule: "0 * * * *" },

  validateConfig(config) {
    const r = Config.safeParse(config);
    return r.success ? { ok: true } : { ok: false, errors: r.error.issues.map((i) => i.message) };
  },

  async poll(ctx: ConnectorContext) {
    const cfg = Config.parse(ctx.config);
    const res = await fetch(`https://www.reddit.com/r/${cfg.subreddit}/new.json?limit=50`, {
      headers: { "user-agent": "acip-connector/1.0" },
    });
    if (!res.ok) throw new Error(`reddit ${res.status}`);
    const data = (await res.json()) as { data?: { children?: { data?: unknown }[] } };
    const items: RawItem[] = (data.data?.children ?? [])
      .map((c) => Post.safeParse(c.data))
      .filter((r) => r.success && (r.data.title || r.data.selftext))
      .map((r) => {
        const p = (r as { data: z.infer<typeof Post> }).data;
        return {
          externalId: p.name,
          payload: p,
          ts: p.created_utc ? new Date(p.created_utc * 1000).toISOString() : undefined,
        };
      });
    return { items };
  },

  normalize(raw: RawItem): NormalizedFeedback {
    const p = Post.parse(raw.payload);
    return {
      externalId: raw.externalId,
      source: "reddit",
      channel: p.permalink,
      ts: raw.ts,
      customer: p.author ? { name: p.author } : undefined,
      message: [p.title, p.selftext].filter(Boolean).join("\n\n"),
    };
  },
};

registerConnector(redditConnector);
