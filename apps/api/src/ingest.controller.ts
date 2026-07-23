import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  NotFoundException,
  Param,
  Post,
} from "@nestjs/common";
import { z } from "zod";
import { NormalizedFeedbackSchema } from "@acip/core";
import { getConnector } from "@acip/connectors";
import { ensureDefaultOrg } from "@acip/db";
import { getQueue, QUEUES } from "@acip/shared";

const IngestBatchSchema = z.object({
  items: z.array(NormalizedFeedbackSchema).min(1).max(1000),
});

@Controller("ingest")
export class IngestController {
  /** Programmatic batch ingestion — validated against the common schema, then queued. */
  @Post("items")
  @HttpCode(202)
  async ingestItems(@Body() body: unknown) {
    const parsed = IngestBatchSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const orgId = await ensureDefaultOrg();
    const queue = getQueue(QUEUES.normalize);
    await queue.addBulk(
      parsed.data.items.map((item) => ({ name: "normalize", data: { orgId, item } })),
    );
    return { accepted: parsed.data.items.length };
  }

  /** Universal inbound webhook: any platform that can POST JSON lands here. */
  @Post("webhook/:type")
  @HttpCode(202)
  async webhook(@Param("type") type: string, @Body() body: unknown) {
    const connector = getConnector(type);
    if (!connector?.parseWebhook) {
      throw new NotFoundException(`no webhook connector registered for "${type}"`);
    }
    const rawItems = connector.parseWebhook(body);
    const items = rawItems
      .map((raw) => NormalizedFeedbackSchema.safeParse(connector.normalize(raw)))
      .filter((r) => r.success)
      .map((r) => (r as { success: true; data: z.infer<typeof NormalizedFeedbackSchema> }).data);
    if (items.length === 0) {
      throw new BadRequestException("payload contained no parseable feedback items");
    }
    const orgId = await ensureDefaultOrg();
    await getQueue(QUEUES.normalize).addBulk(
      items.map((item) => ({ name: "normalize", data: { orgId, item } })),
    );
    return { accepted: items.length, skipped: rawItems.length - items.length };
  }
}
