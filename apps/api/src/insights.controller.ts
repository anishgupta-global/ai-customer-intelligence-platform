import { Controller, Get, Req } from "@nestjs/common";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import {
  alerts,
  clusters,
  db,
  enrichments,
  feedbackItems,
  opportunities,
  recommendations,
} from "@acip/db";
import { orgIdOf, type AuthedRequest } from "./auth.guard";

const DAY_MS = 86_400_000;

@Controller()
export class InsightsController {
  @Get("clusters")
  async listClusters(@Req() req: AuthedRequest) {
    const orgId = await orgIdOf(req);
    const rows = await db
      .select()
      .from(clusters)
      .where(eq(clusters.orgId, orgId))
      .orderBy(desc(clusters.itemCount))
      .limit(50);
    return { clusters: rows.map((c) => ({ ...c, centroid: undefined })) };
  }

  @Get("opportunities")
  async listOpportunities(@Req() req: AuthedRequest) {
    const orgId = await orgIdOf(req);
    const rows = await db
      .select({
        id: opportunities.id,
        clusterId: opportunities.clusterId,
        title: clusters.title,
        kind: clusters.kind,
        itemCount: clusters.itemCount,
        score: opportunities.score,
        scoreBreakdown: opportunities.scoreBreakdown,
        revenueAtRisk: opportunities.revenueAtRisk,
        affectedSegments: opportunities.affectedSegments,
        status: opportunities.status,
        updatedAt: opportunities.updatedAt,
      })
      .from(opportunities)
      .innerJoin(clusters, eq(opportunities.clusterId, clusters.id))
      .where(eq(opportunities.orgId, orgId))
      .orderBy(desc(opportunities.score))
      .limit(50);
    return { opportunities: rows };
  }

  @Get("alerts")
  async listAlerts(@Req() req: AuthedRequest) {
    const orgId = await orgIdOf(req);
    const rows = await db
      .select()
      .from(alerts)
      .where(eq(alerts.orgId, orgId))
      .orderBy(desc(alerts.firedAt))
      .limit(50);
    return { alerts: rows };
  }

  @Get("trends")
  async trends(@Req() req: AuthedRequest) {
    const orgId = await orgIdOf(req);
    const rows = (
      await db.execute(
        sql`SELECT date_trunc('day', fi.ts)::date::text AS day, en.sentiment, count(*)::int AS count
            FROM enrichments en JOIN feedback_items fi ON fi.id = en.item_id
            WHERE en.org_id = ${orgId} AND fi.ts >= now() - interval '30 days'
            GROUP BY 1, 2 ORDER BY 1`,
      )
    ).rows;
    return { sentimentByDay: rows };
  }

  @Get("dashboard/summary")
  async summary(@Req() req: AuthedRequest) {
    const orgId = await orgIdOf(req);
    const [{ totalItems }] = await db
      .select({ totalItems: sql<number>`count(*)::int` })
      .from(feedbackItems)
      .where(eq(feedbackItems.orgId, orgId));
    const [{ last7d }] = await db
      .select({ last7d: sql<number>`count(*)::int` })
      .from(feedbackItems)
      .where(
        and(eq(feedbackItems.orgId, orgId), sql`${feedbackItems.ts} >= now() - interval '7 days'`),
      );
    const [{ prior7d }] = await db
      .select({ prior7d: sql<number>`count(*)::int` })
      .from(feedbackItems)
      .where(
        and(
          eq(feedbackItems.orgId, orgId),
          sql`${feedbackItems.ts} >= now() - interval '14 days' AND ${feedbackItems.ts} < now() - interval '7 days'`,
        ),
      );
    const wow = (a: number, b: number) => (b > 0 ? Math.round(((a - b) / b) * 100) : null);
    const sentiment = await db
      .select({ sentiment: enrichments.sentiment, count: sql<number>`count(*)::int` })
      .from(enrichments)
      .where(eq(enrichments.orgId, orgId))
      .groupBy(enrichments.sentiment);
    const [{ clusterCount }] = await db
      .select({ clusterCount: sql<number>`count(*)::int` })
      .from(clusters)
      .where(eq(clusters.orgId, orgId));
    // Revenue at risk from enrichment, time-bucketed for a week-over-week delta.
    const revBucket = async (clause: string) =>
      Number(
        (
          (
            await db.execute(
              sql`SELECT coalesce(sum(en.revenue_risk), 0)::float AS v
                  FROM enrichments en JOIN feedback_items fi ON fi.id = en.item_id
                  WHERE en.org_id = ${orgId} AND ${sql.raw(clause)}`,
            )
          ).rows[0] as { v: number }
        ).v,
      );
    const revenueAtRisk = await revBucket("fi.ts >= now() - interval '7 days'");
    const revenuePrior = await revBucket(
      "fi.ts >= now() - interval '14 days' AND fi.ts < now() - interval '7 days'",
    );

    // 14-day daily volume + sentiment split for the trend chart.
    const trendRows = (
      await db.execute(
        sql`SELECT (13 - floor(extract(epoch from (now() - fi.ts)) / 86400))::int AS day,
                   en.sentiment, count(*)::int AS count
            FROM feedback_items fi LEFT JOIN enrichments en ON en.item_id = fi.id
            WHERE fi.org_id = ${orgId} AND fi.ts >= now() - interval '14 days'
            GROUP BY 1, 2`,
      )
    ).rows as { day: number; sentiment: string | null; count: number }[];
    const trend = Array.from({ length: 14 }, (_, day) => ({
      day,
      count: 0,
      negative: 0,
      neutral: 0,
      positive: 0,
    }));
    for (const r of trendRows) {
      const b = trend[r.day];
      if (!b) continue;
      b.count += r.count;
      if (r.sentiment && r.sentiment in b) (b as Record<string, number>)[r.sentiment] += r.count;
    }

    const oppRows = await db
      .select({
        clusterId: opportunities.clusterId,
        title: clusters.title,
        kind: clusters.kind,
        itemCount: clusters.itemCount,
        score: opportunities.score,
        revenueAtRisk: opportunities.revenueAtRisk,
        affectedSegments: opportunities.affectedSegments,
      })
      .from(opportunities)
      .innerJoin(clusters, eq(opportunities.clusterId, clusters.id))
      .where(eq(opportunities.orgId, orgId))
      .orderBy(desc(opportunities.score))
      .limit(8);
    const topOpportunities = await Promise.all(
      oppRows.map(async (o) => {
        const counts = (
          await db.execute(
            sql`SELECT
                  count(*) FILTER (WHERE fi.ts >= now() - interval '7 days')::int AS recent,
                  count(*) FILTER (WHERE fi.ts >= now() - interval '14 days' AND fi.ts < now() - interval '7 days')::int AS prior
                FROM cluster_members cm JOIN feedback_items fi ON fi.id = cm.item_id
                WHERE cm.cluster_id = ${o.clusterId}`,
          )
        ).rows[0] as { recent: number; prior: number };
        return { ...o, recent: counts.recent, wow: wow(counts.recent, counts.prior) };
      }),
    );
    const topRecommendations = await db
      .select({
        id: recommendations.id,
        problem: recommendations.problem,
        recommendation: recommendations.recommendation,
        confidence: recommendations.confidence,
        revenueRisk: recommendations.revenueRisk,
        status: recommendations.status,
        evidenceCount: sql<number>`coalesce(array_length(${recommendations.evidenceItemIds}, 1), 0)::int`,
      })
      .from(recommendations)
      .where(eq(recommendations.orgId, orgId))
      .orderBy(desc(recommendations.updatedAt))
      .limit(5);
    const recentAlerts = await db
      .select({
        id: alerts.id,
        title: alerts.title,
        detail: alerts.detail,
        firedAt: alerts.firedAt,
      })
      .from(alerts)
      .where(and(eq(alerts.orgId, orgId), gte(alerts.firedAt, new Date(Date.now() - 14 * DAY_MS))))
      .orderBy(desc(alerts.firedAt))
      .limit(5);
    const recentItems = await db
      .select({
        id: feedbackItems.id,
        source: feedbackItems.source,
        message: feedbackItems.message,
        ts: feedbackItems.ts,
        sentiment: enrichments.sentiment,
        topic: enrichments.topic,
      })
      .from(feedbackItems)
      .leftJoin(enrichments, eq(enrichments.itemId, feedbackItems.id))
      .where(eq(feedbackItems.orgId, orgId))
      .orderBy(desc(feedbackItems.createdAt))
      .limit(8);

    return {
      totalItems,
      itemsLast7d: last7d,
      itemsPrior7d: prior7d,
      itemsWow: wow(last7d, prior7d),
      sentiment: Object.fromEntries(sentiment.map((s) => [s.sentiment, s.count])),
      clusterCount,
      revenueAtRisk,
      revenueWow: wow(revenueAtRisk, revenuePrior),
      trend,
      topOpportunities,
      topRecommendations,
      alerts: recentAlerts,
      recentItems: recentItems.map((i) => ({ ...i, message: i.message.slice(0, 140) })),
    };
  }
}
