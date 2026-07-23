import { z } from "zod";
import type { NormalizedFeedback } from "@acip/core";
import { registerConnector, type Connector, type ConnectorContext, type RawItem } from "./sdk";

const Config = z.object({
  packageName: z.string().min(1),
  /** OAuth2 access token for a service account with androidpublisher scope. */
  accessToken: z.string().min(1),
});

const Review = z
  .object({
    reviewId: z.string(),
    authorName: z.string().optional(),
    comments: z
      .array(
        z.object({
          userComment: z
            .object({
              text: z.string().optional(),
              starRating: z.number().optional(),
              appVersionName: z.string().optional(),
              lastModified: z.object({ seconds: z.union([z.string(), z.number()]) }).optional(),
            })
            .optional(),
        }),
      )
      .default([]),
  })
  .passthrough();

/** Google Play reviews via the androidpublisher v3 API (only reviews from the last week are returned by Google). */
export const googlePlayConnector: Connector = {
  meta: {
    type: "googleplay",
    displayName: "Google Play Reviews",
    auth: "oauth2",
    schedule: "0 */6 * * *",
  },

  validateConfig(config) {
    const r = Config.safeParse(config);
    return r.success ? { ok: true } : { ok: false, errors: r.error.issues.map((i) => i.message) };
  },

  async poll(ctx: ConnectorContext) {
    const cfg = Config.parse(ctx.config);
    const res = await fetch(
      `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${cfg.packageName}/reviews?maxResults=100`,
      { headers: { authorization: `Bearer ${cfg.accessToken}` } },
    );
    if (!res.ok) throw new Error(`googleplay ${res.status}: ${await res.text()}`);
    const data = (await res.json()) as { reviews?: unknown[] };
    const items: RawItem[] = (data.reviews ?? [])
      .map((r) => Review.safeParse(r))
      .filter((r) => r.success && r.data.comments[0]?.userComment?.text)
      .map((r) => {
        const rev = (r as { data: z.infer<typeof Review> }).data;
        const seconds = rev.comments[0]?.userComment?.lastModified?.seconds;
        return {
          externalId: rev.reviewId,
          payload: rev,
          ts: seconds ? new Date(Number(seconds) * 1000).toISOString() : undefined,
        };
      });
    return { items };
  },

  normalize(raw: RawItem): NormalizedFeedback {
    const r = Review.parse(raw.payload);
    const c = r.comments[0]?.userComment;
    return {
      externalId: raw.externalId,
      source: "googleplay",
      channel: "review",
      ts: raw.ts,
      customer: r.authorName ? { name: r.authorName } : undefined,
      productVersion: c?.appVersionName,
      message: c?.text ?? "",
      metadata: c?.starRating !== undefined ? { rating: c.starRating } : undefined,
    };
  },
};

registerConnector(googlePlayConnector);
