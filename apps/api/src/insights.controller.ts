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
    const sentiment = await db
      .select({ sentiment: enrichments.sentiment, count: sql<number>`count(*)::int` })
      .from(enrichments)
      .where(eq(enrichments.orgId, orgId))
      .groupBy(enrichments.sentiment);
    const [{ clusterCount }] = await db
      .select({ clusterCount: sql<number>`count(*)::int` })
      .from(clusters)
      .where(eq(clusters.orgId, orgId));
    const [{ revenueAtRisk }] = await db
      .select({
        revenueAtRisk: sql<number>`coalesce(sum(${opportunities.revenueAtRisk}), 0)::float`,
      })
      .from(opportunities)
      .where(eq(opportunities.orgId, orgId));
    const topOpportunities = await db
      .select({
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
      .limit(5);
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
      sentiment: Object.fromEntries(sentiment.map((s) => [s.sentiment, s.count])),
      clusterCount,
      revenueAtRisk,
      topOpportunities,
      topRecommendations,
      alerts: recentAlerts,
      recentItems: recentItems.map((i) => ({ ...i, message: i.message.slice(0, 140) })),
    };
  }
}
