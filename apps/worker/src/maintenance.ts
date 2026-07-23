import type { Job } from "bullmq";
import { and, eq, lt, sql } from "drizzle-orm";
import { clusterMembers, clusters, db, enrichments, feedbackItems } from "@acip/db";
import { getQueue, logger, QUEUES } from "@acip/shared";

/** Non-terminal statuses → the queue that should move them forward. */
const STALLED_ROUTES: Record<string, (typeof QUEUES)[keyof typeof QUEUES]> = {
  normalized: QUEUES.enrich,
  enriched: QUEUES.embed,
  embedded: QUEUES.cluster,
  budget_hold: QUEUES.enrich,
};

/**
 * Reconcile sweeper: re-enqueues items that landed in Postgres but stalled
 * mid-pipeline (worker crash, transient LLM outage, budget hold). Because every
 * stage is idempotent, replay is safe. This is the durability backstop that
 * makes at-least-once delivery effectively exactly-once.
 */
export async function processReconcile(_job: Job): Promise<string> {
  const cutoff = new Date(Date.now() - 10 * 60_000);
  let requeued = 0;
  for (const [status, queue] of Object.entries(STALLED_ROUTES)) {
    const rows = await db
      .select({ id: feedbackItems.id, orgId: feedbackItems.orgId })
      .from(feedbackItems)
      .where(and(eq(feedbackItems.status, status), lt(feedbackItems.createdAt, cutoff)))
      .limit(500);
    for (const row of rows) {
      await getQueue(queue).add(queue, { itemId: row.id, orgId: row.orgId });
      requeued++;
    }
  }
  if (requeued > 0) logger.info({ requeued }, "reconcile re-enqueued stalled items");
  return `reconciled:${requeued}`;
}

/**
 * Nightly cluster consolidation: refresh each cluster's title from its most
 * common enrichment topic and prune empty clusters. Keeps a cluster's identity
 * from being frozen to whatever its very first item happened to be.
 */
export async function processConsolidate(_job: Job): Promise<string> {
  const rows = await db.select({ id: clusters.id }).from(clusters);
  let updated = 0;
  let pruned = 0;
  for (const { id } of rows) {
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(clusterMembers)
      .where(eq(clusterMembers.clusterId, id));
    if (Number(count) === 0) {
      await db.delete(clusters).where(eq(clusters.id, id));
      pruned++;
      continue;
    }
    const [top] = await db
      .select({
        topic: enrichments.topic,
        kind: enrichments.category,
        n: sql<number>`count(*)::int`,
      })
      .from(clusterMembers)
      .innerJoin(enrichments, eq(enrichments.itemId, clusterMembers.itemId))
      .where(eq(clusterMembers.clusterId, id))
      .groupBy(enrichments.topic, enrichments.category)
      .orderBy(sql`count(*) desc`)
      .limit(1);
    if (top?.topic) {
      await db
        .update(clusters)
        .set({ title: top.topic, kind: top.kind ?? "theme", itemCount: Number(count) })
        .where(eq(clusters.id, id));
      updated++;
    }
  }
  logger.info({ updated, pruned }, "cluster consolidation complete");
  return `consolidated:${updated} pruned:${pruned}`;
}
