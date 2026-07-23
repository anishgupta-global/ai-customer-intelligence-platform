import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
} from "@nestjs/common";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { encryptConfig } from "@acip/core";
import { getConnector, registry } from "@acip/connectors";
import { connectorRuns, connectors, db, writeAudit } from "@acip/db";
import { env, getQueue, QUEUES } from "@acip/shared";
import { orgIdOf, type AuthedRequest } from "./auth.guard";

const CreateSchema = z.object({
  type: z.string().min(1),
  name: z.string().min(1),
  config: z.record(z.unknown()).default({}),
});
const PatchSchema = z.object({
  name: z.string().min(1).optional(),
  config: z.record(z.unknown()).optional(),
  status: z.enum(["active", "paused"]).optional(),
});

@Controller("connectors")
export class ConnectorsController {
  /** Catalog of registered connector types plus this org's configured instances. */
  @Get()
  async list(@Req() req: AuthedRequest) {
    const orgId = await orgIdOf(req);
    const rows = await db
      .select({
        id: connectors.id,
        type: connectors.type,
        name: connectors.name,
        status: connectors.status,
        lastSyncAt: connectors.lastSyncAt,
        createdAt: connectors.createdAt,
      })
      .from(connectors)
      .where(eq(connectors.orgId, orgId));
    const available = [...registry.values()].map((c) => ({
      type: c.meta.type,
      displayName: c.meta.displayName,
      auth: c.meta.auth,
      supportsWebhook: !!c.parseWebhook,
      supportsPolling: !!c.poll,
    }));
    return { connectors: rows, available };
  }

  @Post()
  async create(@Req() req: AuthedRequest, @Body() body: unknown) {
    const parsed = CreateSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const impl = getConnector(parsed.data.type);
    if (!impl) throw new BadRequestException(`unknown connector type "${parsed.data.type}"`);
    const check = impl.validateConfig(parsed.data.config);
    if (!check.ok) throw new BadRequestException({ configErrors: check.errors });

    // Refuse to store credentials in plaintext: secret-bearing connectors need a key.
    const hasSecrets = Object.values(parsed.data.config).some((v) => typeof v === "string");
    if (
      hasSecrets &&
      impl.meta.auth !== "none" &&
      impl.meta.auth !== "webhook" &&
      !env.ENCRYPTION_KEY
    ) {
      throw new BadRequestException(
        "ENCRYPTION_KEY must be set to store credentials for this connector",
      );
    }
    const config = env.ENCRYPTION_KEY
      ? encryptConfig(parsed.data.config, env.ENCRYPTION_KEY)
      : parsed.data.config;

    const orgId = await orgIdOf(req);
    const [row] = await db
      .insert(connectors)
      .values({ orgId, type: parsed.data.type, name: parsed.data.name, config })
      .returning({
        id: connectors.id,
        type: connectors.type,
        name: connectors.name,
        status: connectors.status,
      });
    await writeAudit({
      orgId,
      action: "connector.created",
      target: row.id,
      metadata: { type: row.type },
    });
    return row;
  }

  @Patch(":id")
  async update(@Req() req: AuthedRequest, @Param("id") id: string, @Body() body: unknown) {
    const parsed = PatchSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const orgId = await orgIdOf(req);
    const [existing] = await db
      .select()
      .from(connectors)
      .where(and(eq(connectors.id, id), eq(connectors.orgId, orgId)))
      .limit(1);
    if (!existing) throw new NotFoundException("connector not found");
    const patch: Record<string, unknown> = { ...parsed.data };
    if (parsed.data.config) {
      const impl = getConnector(existing.type);
      const check = impl?.validateConfig(parsed.data.config);
      if (check && !check.ok) throw new BadRequestException({ configErrors: check.errors });
      patch.config = env.ENCRYPTION_KEY
        ? encryptConfig(parsed.data.config, env.ENCRYPTION_KEY)
        : parsed.data.config;
      // Re-enable a paused/failed connector when its config is corrected.
      patch.failureCount = 0;
      if (existing.status === "paused") patch.status = "active";
    }
    await db.update(connectors).set(patch).where(eq(connectors.id, id));
    await writeAudit({ orgId, action: "connector.updated", target: id });
    return { updated: id };
  }

  @Delete(":id")
  async remove(@Req() req: AuthedRequest, @Param("id") id: string) {
    const orgId = await orgIdOf(req);
    await db.delete(connectors).where(and(eq(connectors.id, id), eq(connectors.orgId, orgId)));
    return { deleted: id };
  }

  /** Trigger an immediate sync instead of waiting for the scheduler tick. */
  @Post(":id/sync")
  @HttpCode(202)
  async triggerSync(@Req() req: AuthedRequest, @Param("id") id: string) {
    const orgId = await orgIdOf(req);
    const [existing] = await db
      .select({ id: connectors.id })
      .from(connectors)
      .where(and(eq(connectors.id, id), eq(connectors.orgId, orgId)))
      .limit(1);
    if (!existing) throw new NotFoundException("connector not found");
    await getQueue(QUEUES.sync).add("sync-manual", { connectorId: id });
    return { queued: id };
  }

  @Get(":id/runs")
  async runs(@Req() req: AuthedRequest, @Param("id") id: string) {
    const orgId = await orgIdOf(req);
    const rows = await db
      .select()
      .from(connectorRuns)
      .where(and(eq(connectorRuns.connectorId, id), eq(connectorRuns.orgId, orgId)))
      .orderBy(desc(connectorRuns.startedAt))
      .limit(20);
    return { runs: rows };
  }
}
