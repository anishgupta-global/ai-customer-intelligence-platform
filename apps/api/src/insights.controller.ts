import { Controller, Get } from "@nestjs/common";
import { desc, eq, sql } from "drizzle-orm";
import { clusters, db, enrichments, feedbackItems, opportunities } from "@acip/db";

@Controller()
export class InsightsController {
  @Get("clusters")
  async listClusters() {
    const rows = await db
      .select()
      .from(clusters)
      .orderBy(desc(clusters.itemCount))
      .limit(50);
    return { clusters: rows };
  }

  @Get("opportunities")
  async listOpportunities() {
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
      .orderBy(desc(opportunities.score))
      .limit(50);
    return { opportunities: rows };
  }

  @Get("dashboard/summary")
  async summary() {
    const [{ totalItems }] = await db
      .select({ totalItems: sql<number>`count(*)::int` })
      .from(feedbackItems);
    const [{ last7d }] = await db
      .select({ last7d: sql<number>`count(*)::int` })
      .from(feedbackItems)
      .where(sql`${feedbackItems.ts} >= now() - interval '7 days'`);
    const sentiment = await db
      .select({ sentiment: enrichments.sentiment, count: sql<number>`count(*)::int` })
      .from(enrichments)
      .groupBy(enrichments.sentiment);
    const [{ clusterCount }] = await db
      .select({ clusterCount: sql<number>`count(*)::int` })
      .from(clusters);
    const [{ revenueAtRisk }] = await db
      .select({ revenueAtRisk: sql<number>`coalesce(sum(${opportunities.revenueAtRisk}), 0)::float` })
      .from(opportunities);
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
      .orderBy(desc(opportunities.score))
      .limit(5);

    return {
      totalItems,
      itemsLast7d: last7d,
      sentiment: Object.fromEntries(sentiment.map((s) => [s.sentiment, s.count])),
      clusterCount,
      revenueAtRisk,
      topOpportunities,
    };
  }
}
