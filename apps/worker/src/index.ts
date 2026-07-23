import type { Worker } from "bullmq";
import { createWorker, env, getQueue, logger, QUEUES } from "@acip/shared";
import {
  processCluster,
  processEmbed,
  processEnrich,
  processNormalize,
  processScore,
} from "./pipeline";
import { processSync } from "./sync";
import { processDigest, processRecommend, processTrend } from "./intelligence";
import { processConsolidate, processReconcile } from "./maintenance";

const workers: Worker[] = [
  createWorker(QUEUES.normalize, processNormalize as never, 10),
  createWorker(QUEUES.enrich, processEnrich as never, 5),
  createWorker(QUEUES.embed, processEmbed as never, 10),
  // Clustering mutates centroids; concurrency 1 keeps assignment race-free in v1.
  createWorker(QUEUES.cluster, processCluster as never, 1),
  createWorker(QUEUES.score, processScore as never, 2),
  createWorker(QUEUES.sync, processSync as never, 1),
  createWorker(QUEUES.trend, processTrend as never, 1),
  createWorker(QUEUES.recommend, processRecommend as never, 1),
  createWorker(QUEUES.digest, processDigest as never, 1),
  createWorker(QUEUES.reconcile, processReconcile as never, 1),
  createWorker(QUEUES.consolidate, processConsolidate as never, 1),
];

for (const worker of workers) {
  worker.on("completed", (job, result) => {
    logger.info({ queue: worker.name, jobId: job.id, result }, "job completed");
  });
  worker.on("failed", (job, err) => {
    logger.error(
      { queue: worker.name, jobId: job?.id, attempts: job?.attemptsMade, err: err.message },
      "job failed",
    );
  });
}

/** Re-register the schedule on every boot so cadence changes in env take effect. */
async function scheduleRecurringJobs(): Promise<void> {
  const schedules: {
    queue: (typeof QUEUES)[keyof typeof QUEUES];
    repeat: Record<string, unknown>;
  }[] = [
    { queue: QUEUES.sync, repeat: { every: env.SYNC_INTERVAL_MIN * 60_000 } },
    { queue: QUEUES.trend, repeat: { pattern: "0 * * * *" } },
    { queue: QUEUES.recommend, repeat: { pattern: "30 */6 * * *" } },
    { queue: QUEUES.digest, repeat: { pattern: env.DIGEST_CRON } },
    { queue: QUEUES.reconcile, repeat: { every: 10 * 60_000 } },
    { queue: QUEUES.consolidate, repeat: { pattern: "0 3 * * *" } },
  ];
  for (const { queue, repeat } of schedules) {
    const q = getQueue(queue);
    for (const existing of await q.getRepeatableJobs()) {
      await q.removeRepeatableByKey(existing.key);
    }
    await q.add(`${queue}-tick`, {}, { repeat });
  }
  logger.info("recurring jobs scheduled");
}

scheduleRecurringJobs().catch((err) => logger.error(err, "failed to schedule recurring jobs"));
logger.info({ queues: workers.map((w) => w.name) }, "worker online");

async function shutdown() {
  logger.info("shutting down workers");
  await Promise.all(workers.map((w) => w.close()));
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
