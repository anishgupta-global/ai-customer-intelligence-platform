import assert from "node:assert/strict";
import type { Job } from "bullmq";
import { eq } from "drizzle-orm";
import { clusters, db, ensureDefaultOrg, feedbackItems, opportunities, pool } from "@acip/db";
import {
  processCluster,
  processEmbed,
  processEnrich,
  processNormalize,
  processScore,
} from "./pipeline";

/**
 * Full-pipeline integration test against a real Postgres (+pgvector) using the
 * mock LLM provider. Run with RUN_INTEGRATION=1 (see the `integration` CI job);
 * otherwise it skips so it never runs in the offline unit-test path.
 *
 * It drives the stages directly (no Redis) to assert the data contract:
 * ingest → dedup → enrich → embed → cluster → score → opportunity.
 * Uses tsx + node:assert rather than vitest to load drizzle-orm exactly the way
 * the running app does.
 */
async function drive(orgId: string, item: Record<string, unknown>): Promise<string> {
  const norm = (await processNormalize({ data: { orgId, item } } as Job)) as string;
  if (!norm.startsWith("normalized:")) return norm;
  const id = norm.split(":")[1];
  await processEnrich({ data: { itemId: id, orgId } } as Job);
  await processEmbed({ data: { itemId: id, orgId } } as Job);
  await processCluster({ data: { itemId: id, orgId } } as Job);
  return id;
}

async function main() {
  if (process.env.RUN_INTEGRATION !== "1") {
    console.log("integration test skipped (set RUN_INTEGRATION=1 to run)");
    return;
  }

  const orgId = await ensureDefaultOrg();
  const stamp = Date.now();

  // 1. Similar feedback clusters and scores into an opportunity.
  await drive(orgId, {
    source: "itest",
    externalId: `it-${stamp}-1`,
    company: { plan: "enterprise", arr: 100000 },
    message: "Checkout fails with a PayPal timeout error at payment.",
  });
  await drive(orgId, {
    source: "itest",
    externalId: `it-${stamp}-2`,
    company: { plan: "enterprise", arr: 100000 },
    message: "PayPal payment times out during checkout every time.",
  });

  const cs = await db.select().from(clusters).where(eq(clusters.orgId, orgId));
  assert.ok(cs.length > 0, "expected at least one cluster");
  for (const c of cs) await processScore({ data: { clusterId: c.id, orgId } } as Job);

  const opps = await db.select().from(opportunities).where(eq(opportunities.orgId, orgId));
  assert.ok(opps.length > 0, "expected at least one opportunity");
  assert.ok(
    opps.some((o) => o.score > 0),
    "expected an opportunity with a positive score",
  );

  // 2. Identical content is deduplicated without a second enrichment.
  const msg = "This exact message is a duplicate for dedup testing.";
  await drive(orgId, { source: "itest", externalId: `dup-${stamp}-a`, message: msg });
  const second = await processNormalize({
    data: { orgId, item: { source: "itest", externalId: `dup-${stamp}-b`, message: msg } },
  } as Job);
  assert.equal(second, "deduped:content", "identical content should dedupe");
  const [dupRow] = await db
    .select()
    .from(feedbackItems)
    .where(eq(feedbackItems.externalId, `dup-${stamp}-b`))
    .limit(1);
  assert.equal(dupRow?.status, "duplicate", "duplicate should be marked");

  console.log(`integration OK — clusters:${cs.length} opportunities:${opps.length}`);
}

main()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("integration FAILED:", err);
    await pool.end().catch(() => {});
    process.exit(1);
  });
