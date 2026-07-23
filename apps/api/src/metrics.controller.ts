import { Controller, Get, Header } from "@nestjs/common";
import { collectDefaultMetrics, Gauge, register } from "prom-client";
import { getQueue, QUEUES } from "@acip/shared";

collectDefaultMetrics({ prefix: "acip_" });

const queueGauge = new Gauge({
  name: "acip_queue_jobs",
  help: "BullMQ job counts per queue and state",
  labelNames: ["queue", "state"] as const,
});

/** ioredis queues commands forever while Redis is down — a scrape must never hang. */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms).unref()),
  ]);
}

@Controller("metrics")
export class MetricsController {
  /** Prometheus scrape endpoint: process metrics + live queue depths. */
  @Get()
  @Header("content-type", "text/plain; version=0.0.4; charset=utf-8")
  async metrics(): Promise<string> {
    await Promise.all(
      Object.values(QUEUES).map(async (name) => {
        try {
          const counts = await withTimeout(getQueue(name).getJobCounts(), 1500);
          for (const [state, value] of Object.entries(counts)) {
            queueGauge.set({ queue: name, state }, value as number);
          }
        } catch {
          // Redis unreachable — export process metrics anyway.
        }
      }),
    );
    return register.metrics();
  }
}
