import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Req,
} from "@nestjs/common";
import { z } from "zod";
import { NormalizedFeedbackSchema } from "@acip/core";
import { getConnector } from "@acip/connectors";
import { getQueue, QUEUES } from "@acip/shared";
import { orgIdOf, type AuthedRequest } from "./auth.guard";
import { verifyWebhookSignature, type RawRequest } from "./webhook-verify";

const IngestBatchSchema = z.object({
  items: z.array(NormalizedFeedbackSchema).min(1).max(1000),
});

@Controller("ingest")
export class IngestController {
  /** Programmatic batch ingestion — validated against the common schema, then queued. */
  @Post("items")
  @HttpCode(202)
  async ingestItems(@Req() req: AuthedRequest, @Body() body: unknown) {
    const parsed = IngestBatchSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const orgId = await orgIdOf(req);
    const queue = getQueue(QUEUES.normalize);
    await queue.addBulk(
      parsed.data.items.map((item) => ({ name: "normalize", data: { orgId, item } })),
    );
    return { accepted: parsed.data.items.length };
  }

  /** Universal inbound webhook: any platform that can POST JSON lands here. */
  @Post("webhook/:type")
  @HttpCode(202)
  async webhook(@Req() req: AuthedRequest, @Param("type") type: string, @Body() body: unknown) {
    // Reject forged webhooks when a signing secret is configured for this type.
    if (!verifyWebhookSignature(type, req as unknown as RawRequest)) {
      throw new ForbiddenException("invalid webhook signature");
    }
    // Slack Events API handshake: echo the challenge back.
    const challenge = (body as { type?: string; challenge?: string } | null) ?? {};
    if (challenge.type === "url_verification" && challenge.challenge) {
      return { challenge: challenge.challenge };
    }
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
      // 200, not 4xx: many platforms retry aggressively and disable failing webhooks.
      return { accepted: 0, skipped: rawItems.length };
    }
    const orgId = await orgIdOf(req);
    await getQueue(QUEUES.normalize).addBulk(
      items.map((item) => ({ name: "normalize", data: { orgId, item } })),
    );
    return { accepted: items.length, skipped: rawItems.length - items.length };
  }
}
