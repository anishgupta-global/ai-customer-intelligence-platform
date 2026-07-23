import { z } from "zod";
import type { NormalizedFeedback } from "@acip/core";
import { registerConnector, type Connector, type ConnectorContext, type RawItem } from "./sdk";

const Config = z.object({
  appId: z.string().min(1),
  country: z.string().default("us"),
});

const Entry = z
  .object({
    id: z.object({ label: z.string() }),
    title: z.object({ label: z.string() }).optional(),
    content: z.object({ label: z.string() }).optional(),
    "im:rating": z.object({ label: z.string() }).optional(),
    "im:version": z.object({ label: z.string() }).optional(),
    author: z.object({ name: z.object({ label: z.string() }).optional() }).optional(),
    updated: z.object({ label: z.string() }).optional(),
  })
  .passthrough();

/** Apple App Store reviews via the public RSS feed — no auth required. */
export const appStoreConnector: Connector = {
  meta: {
    type: "appstore",
    displayName: "Apple App Store Reviews",
    auth: "none",
    schedule: "0 */6 * * *",
  },

  validateConfig(config) {
    const r = Config.safeParse(config);
    return r.success ? { ok: true } : { ok: false, errors: r.error.issues.map((i) => i.message) };
  },

  async poll(ctx: ConnectorContext) {
    const cfg = Config.parse(ctx.config);
    const res = await fetch(
      `https://itunes.apple.com/${cfg.country}/rss/customerreviews/id=${cfg.appId}/sortBy=mostRecent/json`,
    );
    if (!res.ok) throw new Error(`appstore rss ${res.status}`);
    const data = (await res.json()) as { feed?: { entry?: unknown[] } };
    // Reviews carry im:rating; the app-info entry does not — dedup handles re-fetches.
    const items: RawItem[] = (data.feed?.entry ?? [])
      .map((e) => Entry.safeParse(e))
      .filter((r) => r.success && r.data["im:rating"] && r.data.content?.label)
      .map((r) => {
        const e = (r as { data: z.infer<typeof Entry> }).data;
        return { externalId: e.id.label, payload: e, ts: e.updated?.label };
      });
    return { items };
  },

  normalize(raw: RawItem): NormalizedFeedback {
    const e = Entry.parse(raw.payload);
    const rating = e["im:rating"]?.label;
    return {
      externalId: raw.externalId,
      source: "appstore",
      channel: "review",
      ts: raw.ts,
      customer: e.author?.name ? { name: e.author.name.label } : undefined,
      productVersion: e["im:version"]?.label,
      message: [e.title?.label, e.content?.label].filter(Boolean).join("\n\n"),
      metadata: rating ? { rating: Number(rating) } : undefined,
    };
  },
};

registerConnector(appStoreConnector);
