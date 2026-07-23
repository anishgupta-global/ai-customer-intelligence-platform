import type { Worker } from "bullmq";
import { createWorker, logger, QUEUES } from "@acip/shared";
import {
  processCluster,
  processEmbed,
  processEnrich,
  processNormalize,
  processScore,
} from "./pipeline";

const workers: Worker[] = [
  createWorker(QUEUES.normalize, processNormalize as never, 10),
  createWorker(QUEUES.enrich, processEnrich as never, 5),
  createWorker(QUEUES.embed, processEmbed as never, 10),
  // Clustering mutates centroids; concurrency 1 keeps assignment race-free in v0.1.
  createWorker(QUEUES.cluster, processCluster as never, 1),
  createWorker(QUEUES.score, processScore as never, 2),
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

logger.info({ queues: workers.map((w) => w.name) }, "worker online");

async function shutdown() {
  logger.info("shutting down workers");
  await Promise.all(workers.map((w) => w.close()));
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
