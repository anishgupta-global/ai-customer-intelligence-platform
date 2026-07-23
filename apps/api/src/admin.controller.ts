import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
} from "@nestjs/common";
import { z } from "zod";
import { getQueue, QUEUES, type QueueName } from "@acip/shared";

const QUEUE_NAMES = Object.values(QUEUES);
const TRIGGERABLE: QueueName[] = [QUEUES.sync, QUEUES.trend, QUEUES.recommend, QUEUES.digest];

const RetrySchema = z.object({
  queue: z.enum(QUEUE_NAMES as [string, ...string[]]),
  jobId: z.string().min(1),
});

@Controller("admin")
export class AdminController {
  /** Dead-letter view: failed jobs across all queues, with reasons. */
  @Get("dlq")
  async dlq() {
    const failed = [];
    for (const name of QUEUE_NAMES) {
      const jobs = await getQueue(name).getFailed(0, 20);
      failed.push(
        ...jobs.map((j) => ({
          queue: name,
          jobId: j.id,
          name: j.name,
          attemptsMade: j.attemptsMade,
          failedReason: j.failedReason?.slice(0, 500),
          timestamp: j.timestamp,
        })),
      );
    }
    return { failed };
  }

  /** Replay a failed job — pipeline stages are idempotent, so this is safe. */
  @Post("dlq/retry")
  async retry(@Body() body: unknown) {
    const parsed = RetrySchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const job = await getQueue(parsed.data.queue as QueueName).getJob(parsed.data.jobId);
    if (!job) throw new NotFoundException("job not found");
    await job.retry();
    return { retried: parsed.data.jobId };
  }

  /** Run a scheduled job now (sync | trend | recommend | digest). */
  @Post("jobs/:queue")
  @HttpCode(202)
  async trigger(@Param("queue") queue: string) {
    if (!TRIGGERABLE.includes(queue as QueueName)) {
      throw new BadRequestException(`queue must be one of: ${TRIGGERABLE.join(", ")}`);
    }
    await getQueue(queue as QueueName).add(`${queue}-manual`, {});
    return { queued: queue };
  }

  @Get("queues")
  async queues() {
    const stats = [];
    for (const name of QUEUE_NAMES) {
      stats.push({ queue: name, counts: await getQueue(name).getJobCounts() });
    }
    return { queues: stats };
  }
}
