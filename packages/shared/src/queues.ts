import { Queue, Worker, type Processor, type JobsOptions } from "bullmq";
import IORedis from "ioredis";
import { env } from "./env";
import { logger } from "./logger";

/** Without an error listener, one failed Redis connection crashes the process. */
function makeConnection(): IORedis {
  const conn = new IORedis(env.REDIS_URL, { maxRetriesPerRequest: null });
  conn.on("error", (err) => logger.warn({ err: err.message }, "redis connection error"));
  return conn;
}

/** Pipeline stages + scheduled automation. Each stage consumes its queue and enqueues the next. */
export const QUEUES = {
  normalize: "normalize",
  enrich: "enrich",
  embed: "embed",
  cluster: "cluster",
  score: "score",
  sync: "sync",
  trend: "trend",
  recommend: "recommend",
  digest: "digest",
  reconcile: "reconcile",
  consolidate: "consolidate",
} as const;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];

export const DEFAULT_JOB_OPTS: JobsOptions = {
  attempts: 5,
  backoff: { type: "exponential", delay: 2000 },
  removeOnComplete: 1000,
  removeOnFail: 5000,
};

let sharedConnection: IORedis | undefined;
function connection(): IORedis {
  if (!sharedConnection) {
    sharedConnection = makeConnection();
  }
  return sharedConnection;
}

const queues = new Map<QueueName, Queue>();

export function getQueue(name: QueueName): Queue {
  let q = queues.get(name);
  if (!q) {
    q = new Queue(name, { connection: connection(), defaultJobOptions: DEFAULT_JOB_OPTS });
    queues.set(name, q);
  }
  return q;
}

/** Workers get a dedicated blocking connection, per BullMQ requirements. */
export function createWorker<T = unknown>(
  name: QueueName,
  processor: Processor<T>,
  concurrency = 5,
): Worker<T> {
  return new Worker<T>(name, processor, {
    connection: makeConnection(),
    concurrency,
  });
}

export async function closeQueues(): Promise<void> {
  await Promise.all([...queues.values()].map((q) => q.close()));
  await sharedConnection?.quit();
}
