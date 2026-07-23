import type { Job } from "bullmq";
import { and, desc, eq, gte, isNull, sql } from "drizzle-orm";
import { generateRecommendation, type RecommendationInput } from "@acip/ai";
import {
  alerts,
  clusterMembers,
  clusters,
  db,
  digests,
  enrichments,
  feedbackItems,
  opportunities,
  organizations,
  recommendations,
} from "@acip/db";
import { env, logger } from "@acip/shared";
import { sendEmail, sendSlack } from "./notify";

const DAY_MS = 86_400_000;

/**
 * Trend tick: detect emerging issues — clusters whose weekly report volume
 * accelerated past the configured velocity threshold — and fire alerts.
 */
export async function processTrend(_job: Job): Promise<string> {
  const orgs = await db.select({ id: organizations.id }).from(organizations);
  let fired = 0;
  for (const org of orgs) {
    const rows = (
      await db.execute(
        sql`SELECT cm.cluster_id,
              count(*) FILTER (WHERE fi.ts >= now() - interval '7 days')::int AS recent,
              count(*) FILTER (WHERE fi.ts >= now() - interval '14 days'
                                 AND fi.ts <  now() - interval '7 days')::int AS prior
            FROM cluster_members cm
            JOIN feedback_items fi ON fi.id = cm.item_id
            WHERE fi.org_id = ${org.id}
            GROUP BY cm.cluster_id`,
      )
    ).rows as { cluster_id: string; recent: number; prior: number }[];

    for (const row of rows) {
      const velocity = (row.recent - row.prior) / Math.max(row.prior, 1);
      if (row.recent < env.TREND_MIN_ITEMS || velocity < env.TREND_MIN_VELOCITY) continue;

      const [recentAlert] = await db
        .select({ id: alerts.id })
        .from(alerts)
        .where(
          and(
            eq(alerts.orgId, org.id),
            eq(alerts.clusterId, row.cluster_id),
            isNull(alerts.resolvedAt),
            gte(alerts.firedAt, new Date(Date.now() - DAY_MS)),
          ),
        )
        .limit(1);
      if (recentAlert) continue;

      const [cluster] = await db
        .select({ title: clusters.title })
        .from(clusters)
        .where(eq(clusters.id, row.cluster_id))
        .limit(1);
      const pct = Math.round(velocity * 100);
      const title = `Emerging: "${cluster?.title ?? "theme"}" +${pct}% week-over-week`;
      await db.insert(alerts).values({
        orgId: org.id,
        kind: "emerging_issue",
        clusterId: row.cluster_id,
        title,
        detail: `${row.recent} reports in the last 7 days vs ${row.prior} the week before.`,
        payload: { recent: row.recent, prior: row.prior, velocity },
      });
      await sendSlack(
        `:rotating_light: ${title}\n${row.recent} reports this week (prev ${row.prior}).`,
      );
      fired++;
    }
  }
  return `alerts:${fired}`;
}

/**
 * Recommendation tick: turn the top opportunities into grounded, actionable
 * recommendations. Evidence item IDs come from actual cluster members — the
 * LLM writes text only and can never invent citations.
 */
export async function processRecommend(_job: Job): Promise<string> {
  const orgs = await db.select({ id: organizations.id }).from(organizations);
  let generated = 0;
  for (const org of orgs) {
    const top = await db
      .select({
        opportunityId: opportunities.id,
        clusterId: opportunities.clusterId,
        score: opportunities.score,
        revenueAtRisk: opportunities.revenueAtRisk,
        segments: opportunities.affectedSegments,
        breakdown: opportunities.scoreBreakdown,
        oppUpdatedAt: opportunities.updatedAt,
        title: clusters.title,
        kind: clusters.kind,
        itemCount: clusters.itemCount,
      })
      .from(opportunities)
      .innerJoin(clusters, eq(opportunities.clusterId, clusters.id))
      .where(eq(opportunities.orgId, org.id))
      .orderBy(desc(opportunities.score))
      .limit(env.RECOMMEND_TOP_N);

    for (const opp of top) {
      if (opp.itemCount < env.RECOMMEND_MIN_ITEMS) continue;
      const [existing] = await db
        .select({ updatedAt: recommendations.updatedAt })
        .from(recommendations)
        .where(eq(recommendations.opportunityId, opp.opportunityId))
        .limit(1);
      if (existing && existing.updatedAt >= opp.oppUpdatedAt) continue;

      const members = await db
        .select({
          itemId: clusterMembers.itemId,
          message: feedbackItems.message,
          rootCause: enrichments.rootCause,
        })
        .from(clusterMembers)
        .innerJoin(feedbackItems, eq(clusterMembers.itemId, feedbackItems.id))
        .leftJoin(enrichments, eq(enrichments.itemId, clusterMembers.itemId))
        .where(eq(clusterMembers.clusterId, opp.clusterId))
        .orderBy(desc(clusterMembers.similarity))
        .limit(10);
      // Grounding guardrail: no evidence, no recommendation.
      if (members.length === 0) continue;

      const rootCauses = [
        ...new Set(members.map((m) => m.rootCause).filter((r): r is string => !!r)),
      ];
      const breakdown = opp.breakdown as { trendVelocity?: { raw?: number } } | null;
      const input: RecommendationInput = {
        clusterTitle: opp.title,
        clusterKind: opp.kind,
        itemCount: opp.itemCount,
        score: opp.score,
        revenueAtRisk: opp.revenueAtRisk,
        trendVelocity: breakdown?.trendVelocity?.raw ?? 0,
        segments: (opp.segments ?? {}) as Record<string, number>,
        topRootCauses: rootCauses.slice(0, 3),
        sampleMessages: members.slice(0, 5).map((m) => m.message.slice(0, 400)),
      };
      const { text, model, promptVersion } = await generateRecommendation(input);
      const values = {
        orgId: org.id,
        opportunityId: opp.opportunityId,
        clusterId: opp.clusterId,
        problem: text.problem,
        rootCause: text.rootCause,
        affected: text.affected,
        revenueRisk: opp.revenueAtRisk,
        recommendation: text.recommendation,
        expectedImpact: text.expectedImpact,
        confidence: text.confidence,
        evidenceItemIds: members.map((m) => m.itemId),
        model,
        promptVersion,
        updatedAt: new Date(),
      };
      const { orgId: _o, opportunityId: _p, ...updateSet } = values;
      await db
        .insert(recommendations)
        .values(values)
        .onConflictDoUpdate({ target: recommendations.opportunityId, set: updateSet });
      generated++;
    }
  }
  return `recommendations:${generated}`;
}

/** Digest tick: weekly executive summary, stored and delivered to Slack/email. */
export async function processDigest(_job: Job): Promise<string> {
  const orgs = await db
    .select({ id: organizations.id, name: organizations.name })
    .from(organizations);
  let sent = 0;
  for (const org of orgs) {
    const [{ newItems }] = await db
      .select({ newItems: sql<number>`count(*)::int` })
      .from(feedbackItems)
      .where(
        and(eq(feedbackItems.orgId, org.id), sql`${feedbackItems.ts} >= now() - interval '7 days'`),
      );
    const sentiment = await db
      .select({ sentiment: enrichments.sentiment, count: sql<number>`count(*)::int` })
      .from(enrichments)
      .innerJoin(feedbackItems, eq(enrichments.itemId, feedbackItems.id))
      .where(
        and(eq(enrichments.orgId, org.id), sql`${feedbackItems.ts} >= now() - interval '7 days'`),
      )
      .groupBy(enrichments.sentiment);
    const topOpps = await db
      .select({
        title: clusters.title,
        score: opportunities.score,
        revenueAtRisk: opportunities.revenueAtRisk,
        itemCount: clusters.itemCount,
      })
      .from(opportunities)
      .innerJoin(clusters, eq(opportunities.clusterId, clusters.id))
      .where(eq(opportunities.orgId, org.id))
      .orderBy(desc(opportunities.score))
      .limit(5);
    const topRecs = await db
      .select({ problem: recommendations.problem, recommendation: recommendations.recommendation })
      .from(recommendations)
      .where(and(eq(recommendations.orgId, org.id), eq(recommendations.status, "proposed")))
      .orderBy(desc(recommendations.updatedAt))
      .limit(3);
    const recentAlerts = await db
      .select({ title: alerts.title })
      .from(alerts)
      .where(and(eq(alerts.orgId, org.id), gte(alerts.firedAt, new Date(Date.now() - 7 * DAY_MS))))
      .limit(5);

    const s = Object.fromEntries(sentiment.map((x) => [x.sentiment, x.count]));
    const lines = [
      `*Weekly customer intelligence — ${org.name}*`,
      ``,
      `*${newItems}* new feedback items · sentiment: ${s.positive ?? 0} positive / ${s.neutral ?? 0} neutral / ${s.negative ?? 0} negative`,
      ``,
      `*Top opportunities:*`,
      ...topOpps.map(
        (o, i) =>
          `${i + 1}. ${o.title} — score ${o.score}, ${o.itemCount} reports, $${Math.round(o.revenueAtRisk).toLocaleString("en-US")} at risk`,
      ),
      ...(recentAlerts.length
        ? [``, `*Alerts this week:*`, ...recentAlerts.map((a) => `• ${a.title}`)]
        : []),
      ...(topRecs.length
        ? [``, `*Proposed actions:*`, ...topRecs.map((r) => `• ${r.recommendation}`)]
        : []),
    ];
    const markdown = lines.join("\n");

    const channels: string[] = [];
    if (await sendSlack(markdown)) channels.push("slack");
    if (await sendEmail(`Weekly customer intelligence — ${org.name}`, markdown))
      channels.push("email");

    await db.insert(digests).values({
      orgId: org.id,
      kind: "weekly",
      content: { newItems, sentiment: s, topOpps, topRecs, alerts: recentAlerts },
      markdown,
      channels,
    });
    sent++;
    logger.info({ org: org.name, channels }, "digest generated");
  }
  return `digests:${sent}`;
}
