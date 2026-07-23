import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import type { Job } from "bullmq";
import { clusters, db, ensureDefaultOrg, feedbackItems, opportunities, pool } from "@acip/db";
import {
  processCluster,
  processEmbed,
  processEnrich,
  processNormalize,
  processScore,
} from "./pipeline";

/**
 * Full-pipeline integration test against a real Postgres (+pgvector) and the
 * mock LLM provider. Runs only when RUN_INTEGRATION=1 with LLM_PROVIDER=mock,
 * so `pnpm test` stays offline and fast; CI runs it with DB services.
 *
 * It drives the stages directly (no Redis) to assert the data contract:
 * ingest → dedup → enrich → embed → cluster → score → opportunity.
 */
const run = process.env.RUN_INTEGRATION === "1";

describe.skipIf(!run)("pipeline (integration)", () => {
  let orgId: string;

  const drive = async (item: Record<string, unknown>) => {
    const norm = (await processNormalize({ data: { orgId, item } } as Job)) as string;
    if (!norm.startsWith("normalized:")) return norm;
    const id = norm.split(":")[1];
    await processEnrich({ data: { itemId: id, orgId } } as Job);
    await processEmbed({ data: { itemId: id, orgId } } as Job);
    await processCluster({ data: { itemId: id, orgId } } as Job);
    return id;
  };

  beforeAll(async () => {
    orgId = await ensureDefaultOrg();
  });

  afterAll(async () => {
    await pool.end();
  });

  it("ingests, enriches, clusters and scores similar feedback into one opportunity", async () => {
    const base = { source: "itest", company: { plan: "enterprise", arr: 100000 } };
    await drive({
      ...base,
      externalId: `it-${Date.now()}-1`,
      message: "Checkout fails with a PayPal timeout error at payment.",
    });
    await drive({
      ...base,
      externalId: `it-${Date.now()}-2`,
      message: "PayPal payment times out during checkout every time.",
    });

    // score is debounced in prod; call it directly here.
    const members = await db.select().from(clusters).where(eq(clusters.orgId, orgId));
    expect(members.length).toBeGreaterThan(0);
    for (const c of members) await processScore({ data: { clusterId: c.id, orgId } } as Job);

    const opps = await db.select().from(opportunities).where(eq(opportunities.orgId, orgId));
    expect(opps.length).toBeGreaterThan(0);
    expect(opps.some((o) => o.score > 0)).toBe(true);
  });

  it("deduplicates identical content without a second enrichment", async () => {
    const msg = "This exact message is a duplicate for dedup testing.";
    const ext1 = `dup-${Date.now()}-a`;
    const ext2 = `dup-${Date.now()}-b`;
    await drive({ source: "itest", externalId: ext1, message: msg });
    const second = await processNormalize({
      data: { orgId, item: { source: "itest", externalId: ext2, message: msg } },
    } as Job);
    expect(second).toBe("deduped:content");
    const [row] = await db
      .select()
      .from(feedbackItems)
      .where(and(eq(feedbackItems.orgId, orgId), eq(feedbackItems.externalId, ext2)))
      .limit(1);
    expect(row?.status).toBe("duplicate");
  });
});
