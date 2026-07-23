import type { Job } from "bullmq";
import { eq } from "drizzle-orm";
import { decryptConfig, NormalizedFeedbackSchema } from "@acip/core";
import { getConnector } from "@acip/connectors";
import { connectorRuns, connectors, db, writeAudit } from "@acip/db";
import { env, getQueue, logger, QUEUES } from "@acip/shared";

/**
 * Connector sync tick: polls every active pull-based connector, normalizes new
 * items into the pipeline, and checkpoints the cursor so crashed syncs resume
 * without re-importing (external-id dedup is the second safety net).
 */
export async function processSync(job: Job<{ connectorId?: string }>): Promise<string> {
  const rows = job.data.connectorId
    ? await db.select().from(connectors).where(eq(connectors.id, job.data.connectorId))
    : await db.select().from(connectors).where(eq(connectors.status, "active"));

  let synced = 0;
  let failed = 0;
  for (const row of rows) {
    const impl = getConnector(row.type);
    if (!impl?.poll) continue;

    const [run] = await db
      .insert(connectorRuns)
      .values({ connectorId: row.id, orgId: row.orgId })
      .returning({ id: connectorRuns.id });
    try {
      const cursor = (row.cursor as { value?: unknown } | null)?.value;
      // Credentials are encrypted at rest; decrypt only in memory for the call.
      const config = env.ENCRYPTION_KEY
        ? decryptConfig(row.config ?? {}, env.ENCRYPTION_KEY)
        : (row.config ?? {});
      const result = await impl.poll({ config }, cursor);
      const items = result.items
        .map((raw) => NormalizedFeedbackSchema.safeParse(impl.normalize(raw)))
        .filter((r) => r.success)
        .map((r) => (r as { success: true; data: unknown }).data);
      if (items.length > 0) {
        await getQueue(QUEUES.normalize).addBulk(
          items.map((item) => ({ name: "normalize", data: { orgId: row.orgId, item } })),
        );
      }
      await db
        .update(connectors)
        .set({
          cursor: { value: result.nextCursor ?? cursor ?? null },
          lastSyncAt: new Date(),
          failureCount: 0,
        })
        .where(eq(connectors.id, row.id));
      await db
        .update(connectorRuns)
        .set({ finishedAt: new Date(), status: "success", itemsIn: items.length })
        .where(eq(connectorRuns.id, run.id));
      synced++;
    } catch (err) {
      failed++;
      logger.warn({ connector: row.type, id: row.id, err: String(err) }, "connector sync failed");
      await db
        .update(connectorRuns)
        .set({ finishedAt: new Date(), status: "failed", error: String(err).slice(0, 2000) })
        .where(eq(connectorRuns.id, run.id));

      // Auto-pause after repeated failures so a broken connector stops burning
      // API calls every tick; surfaced via audit log and connector status.
      const failureCount = row.failureCount + 1;
      const shouldPause = failureCount >= env.CONNECTOR_MAX_FAILURES;
      await db
        .update(connectors)
        .set({ failureCount, status: shouldPause ? "paused" : row.status })
        .where(eq(connectors.id, row.id));
      if (shouldPause) {
        await writeAudit({
          orgId: row.orgId,
          actor: "system",
          action: "connector.auto_paused",
          target: row.id,
          metadata: { type: row.type, failureCount },
        });
      }
    }
  }
  return `synced:${synced} failed:${failed}`;
}
