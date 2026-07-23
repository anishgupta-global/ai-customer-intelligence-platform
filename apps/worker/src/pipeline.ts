import { createHash } from "node:crypto";
import type { Job } from "bullmq";
import { and, eq, sql } from "drizzle-orm";
import {
  CLUSTER_SIM_THRESHOLD,
  LEVEL_SCORE,
  NormalizedFeedbackSchema,
  scoreOpportunity,
  type Level,
  type NormalizedFeedback,
  type OpportunitySignals,
  type ScoringWeights,
  DEFAULT_WEIGHTS,
} from "@acip/core";
import { detectLanguage, embedText, enrichItem } from "@acip/ai";
import {
  clusterMembers,
  clusters,
  dailySpendUsd,
  db,
  embeddings,
  enrichments,
  feedbackItems,
  opportunities,
  recordLlmCall,
  scoringConfigs,
} from "@acip/db";
import { env, getQueue, logger, QUEUES } from "@acip/shared";

interface ItemJob {
  itemId: string;
  orgId: string;
}

/** Stage 1: validate, dedup by content hash, persist, hand off to enrichment. */
export async function processNormalize(
  job: Job<{ orgId: string; item: NormalizedFeedback }>,
): Promise<string> {
  const { orgId } = job.data;
  const item = NormalizedFeedbackSchema.parse(job.data.item);
  const contentHash = createHash("sha256")
    .update(item.message.trim().toLowerCase())
    .digest("hex")
    .slice(0, 32);

  const [contentDup] = await db
    .select({ id: feedbackItems.id })
    .from(feedbackItems)
    .where(and(eq(feedbackItems.orgId, orgId), eq(feedbackItems.contentHash, contentHash)))
    .limit(1);

  const [inserted] = await db
    .insert(feedbackItems)
    .values({
      orgId,
      externalId: item.externalId,
      source: item.source,
      channel: item.channel,
      ts: item.ts ? new Date(item.ts) : new Date(),
      customer: item.customer,
      company: item.company,
      plan: item.plan,
      region: item.region,
      journeyStage: item.journeyStage,
      productVersion: item.productVersion,
      message: item.message,
      attachments: item.attachments,
      metadata: item.metadata,
      contentHash,
      language: item.language ?? detectLanguage(item.message),
      status: "normalized",
    })
    .onConflictDoNothing({
      target: [feedbackItems.orgId, feedbackItems.source, feedbackItems.externalId],
    })
    .returning({ id: feedbackItems.id });

  if (!inserted) return "skipped:duplicate-external-id";

  if (contentDup) {
    // Exact content duplicate: link it, copy the existing enrichment, skip all LLM spend.
    await db
      .update(feedbackItems)
      .set({ dedupOf: contentDup.id, status: "duplicate" })
      .where(eq(feedbackItems.id, inserted.id));
    const [existing] = await db
      .select()
      .from(enrichments)
      .where(eq(enrichments.itemId, contentDup.id))
      .limit(1);
    if (existing) {
      const { itemId: _old, ...rest } = existing;
      await db
        .insert(enrichments)
        .values({ ...rest, itemId: inserted.id })
        .onConflictDoNothing();
    }
    return "deduped:content";
  }

  await getQueue(QUEUES.enrich).add("enrich", { itemId: inserted.id, orgId } satisfies ItemJob);
  return `normalized:${inserted.id}`;
}

/** Stage 2: one structured LLM call extracts all enrichment fields. */
export async function processEnrich(job: Job<ItemJob>): Promise<string> {
  const { itemId, orgId } = job.data;
  const [row] = await db.select().from(feedbackItems).where(eq(feedbackItems.id, itemId)).limit(1);
  if (!row) return "skipped:missing-item";

  // Hard cost ceiling: stop spending once the org's daily budget is exhausted.
  // Items stay visible un-enriched and are retried by the reconcile sweeper.
  if (env.LLM_PROVIDER !== "mock" && env.LLM_DAILY_BUDGET_USD > 0) {
    const spent = await dailySpendUsd(orgId);
    if (spent >= env.LLM_DAILY_BUDGET_USD) {
      await db
        .update(feedbackItems)
        .set({ status: "budget_hold" })
        .where(eq(feedbackItems.id, itemId));
      logger.warn({ orgId, spent, budget: env.LLM_DAILY_BUDGET_USD }, "daily LLM budget reached");
      return "skipped:budget";
    }
  }

  const normalized: NormalizedFeedback = {
    externalId: row.externalId,
    source: row.source,
    channel: row.channel ?? undefined,
    language: row.language ?? undefined,
    customer: row.customer as NormalizedFeedback["customer"],
    company: row.company as NormalizedFeedback["company"],
    plan: row.plan ?? undefined,
    journeyStage: row.journeyStage ?? undefined,
    productVersion: row.productVersion ?? undefined,
    message: row.message,
  };

  const started = Date.now();
  const { enrichment, provider, model, promptVersion, usage, costUsd } =
    await enrichItem(normalized);
  const values = { itemId, orgId, ...enrichment, model, promptVersion };
  const { itemId: _pk, ...updateSet } = values;
  await db
    .insert(enrichments)
    .values(values)
    .onConflictDoUpdate({ target: enrichments.itemId, set: updateSet });
  await db.update(feedbackItems).set({ status: "enriched" }).where(eq(feedbackItems.id, itemId));

  if (provider !== "mock") {
    await recordLlmCall({
      orgId,
      kind: "enrich",
      provider,
      model,
      inputTokens: usage?.inputTokens ?? 0,
      outputTokens: usage?.outputTokens ?? 0,
      costUsd,
      latencyMs: Date.now() - started,
    });
  }

  await getQueue(QUEUES.embed).add("embed", { itemId, orgId } satisfies ItemJob);
  return `enriched:${itemId}`;
}

/** Stage 3: compute the embedding vector used for clustering and search. */
export async function processEmbed(job: Job<ItemJob>): Promise<string> {
  const { itemId, orgId } = job.data;
  const [row] = await db
    .select({ message: feedbackItems.message })
    .from(feedbackItems)
    .where(eq(feedbackItems.id, itemId))
    .limit(1);
  if (!row) return "skipped:missing-item";

  const { vec, model } = await embedText(row.message);
  await db.insert(embeddings).values({ itemId, orgId, vec, model }).onConflictDoNothing();
  await db.update(feedbackItems).set({ status: "embedded" }).where(eq(feedbackItems.id, itemId));

  await getQueue(QUEUES.cluster).add("cluster", { itemId, orgId } satisfies ItemJob);
  return `embedded:${itemId}`;
}

/** Stage 4: nearest-centroid incremental clustering via pgvector. */
export async function processCluster(job: Job<ItemJob>): Promise<string> {
  const { itemId, orgId } = job.data;
  const [emb] = await db.select().from(embeddings).where(eq(embeddings.itemId, itemId)).limit(1);
  if (!emb) return "skipped:missing-embedding";
  const [item] = await db
    .select({ ts: feedbackItems.ts })
    .from(feedbackItems)
    .where(eq(feedbackItems.id, itemId))
    .limit(1);
  const [en] = await db.select().from(enrichments).where(eq(enrichments.itemId, itemId)).limit(1);

  const vecStr = `[${emb.vec.join(",")}]`;
  const result = await db.execute(
    sql`SELECT id, item_count, centroid::text AS centroid,
               1 - (centroid <=> ${vecStr}::vector) AS sim
        FROM clusters
        WHERE org_id = ${orgId}
        ORDER BY centroid <=> ${vecStr}::vector
        LIMIT 1`,
  );
  const nearest = result.rows[0] as
    { id: string; item_count: number; centroid: string; sim: number } | undefined;

  let clusterId: string;
  let similarity = 1;
  if (nearest && Number(nearest.sim) >= CLUSTER_SIM_THRESHOLD) {
    clusterId = nearest.id;
    similarity = Number(nearest.sim);
    const centroid = JSON.parse(nearest.centroid) as number[];
    const n = Number(nearest.item_count);
    const merged = centroid.map((c, i) => (c * n + emb.vec[i]) / (n + 1));
    const norm = Math.sqrt(merged.reduce((acc, v) => acc + v * v, 0)) || 1;
    await db
      .update(clusters)
      .set({
        centroid: merged.map((v) => v / norm),
        itemCount: n + 1,
        lastSeen: item?.ts ?? new Date(),
      })
      .where(eq(clusters.id, clusterId));
  } else {
    const [created] = await db
      .insert(clusters)
      .values({
        orgId,
        title: en?.topic ?? "general",
        kind: en?.category ?? "theme",
        centroid: emb.vec,
        itemCount: 1,
        firstSeen: item?.ts ?? new Date(),
        lastSeen: item?.ts ?? new Date(),
      })
      .returning({ id: clusters.id });
    clusterId = created.id;
  }

  await db.insert(clusterMembers).values({ clusterId, itemId, similarity }).onConflictDoNothing();
  await db.update(feedbackItems).set({ status: "clustered" }).where(eq(feedbackItems.id, itemId));

  // Debounce scoring: a deterministic delayed jobId collapses a burst of new
  // members for the same cluster into a single rescore instead of one per item.
  // BullMQ custom job IDs may not contain ":" — use a hyphen separator.
  await getQueue(QUEUES.score).add(
    "score",
    { clusterId, orgId },
    { jobId: `score-${clusterId}`, delay: 5000 },
  );
  return `clustered:${itemId}→${clusterId}`;
}

/** Stage 5: aggregate cluster signals and (re)score the opportunity. */
export async function processScore(
  job: Job<{ clusterId: string; orgId: string }>,
): Promise<string> {
  const { clusterId, orgId } = job.data;
  const members = await db
    .select({ en: enrichments, ts: feedbackItems.ts })
    .from(clusterMembers)
    .innerJoin(feedbackItems, eq(clusterMembers.itemId, feedbackItems.id))
    .leftJoin(enrichments, eq(enrichments.itemId, clusterMembers.itemId))
    .where(eq(clusterMembers.clusterId, clusterId));
  if (members.length === 0) return "skipped:empty-cluster";

  const enriched = members.filter((m) => m.en !== null).map((m) => m.en!);
  const level = (l: string | null | undefined) => LEVEL_SCORE[(l ?? "low") as Level] ?? 0.25;
  const avg = (vals: number[]) => (vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0);

  const now = Date.now();
  const DAY = 86_400_000;
  const recent = members.filter((m) => now - m.ts.getTime() <= 7 * DAY).length;
  const prior = members.filter((m) => {
    const age = now - m.ts.getTime();
    return age > 7 * DAY && age <= 14 * DAY;
  }).length;

  const segments: Record<string, number> = {};
  for (const e of enriched) {
    const seg = e.segment ?? "unknown";
    segments[seg] = (segments[seg] ?? 0) + 1;
  }

  const revenueAtRisk = enriched.reduce((acc, e) => acc + (e.revenueRisk ?? 0), 0);
  const signals: OpportunitySignals = {
    frequency: members.length,
    trendVelocity: Math.max(-1, Math.min(1, (recent - prior) / Math.max(prior, 1))),
    revenueAtRisk,
    severity: avg(enriched.map((e) => level(e.severity))),
    urgency: avg(enriched.map((e) => level(e.urgency))),
    confidence: avg(enriched.map((e) => e.confidence)),
    businessImpact: enriched.length
      ? enriched.filter((e) => (e.revenueRisk ?? 0) > 0).length / enriched.length
      : 0,
    segmentWeight: enriched.length ? (segments["enterprise"] ?? 0) / enriched.length : 0,
  };

  const [config] = await db
    .select()
    .from(scoringConfigs)
    .where(and(eq(scoringConfigs.orgId, orgId), eq(scoringConfigs.isActive, true)))
    .limit(1);
  const weights = { ...DEFAULT_WEIGHTS, ...(config?.weights ?? {}) } as ScoringWeights;

  const { score, breakdown } = scoreOpportunity(signals, weights);
  await db
    .insert(opportunities)
    .values({
      orgId,
      clusterId,
      score,
      scoreBreakdown: breakdown as unknown as Record<string, unknown>,
      revenueAtRisk,
      affectedSegments: segments,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: opportunities.clusterId,
      set: {
        score,
        scoreBreakdown: breakdown as unknown as Record<string, unknown>,
        revenueAtRisk,
        affectedSegments: segments,
        updatedAt: new Date(),
      },
    });

  logger.debug({ clusterId, score }, "opportunity scored");
  return `scored:${clusterId}=${score}`;
}
