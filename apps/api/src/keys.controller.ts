import { randomBytes } from "node:crypto";
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
} from "@nestjs/common";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { apiKeys, db } from "@acip/db";
import { invalidateKeyCache, orgIdOf, sha256, type AuthedRequest } from "./auth.guard";

const CreateKeySchema = z.object({ name: z.string().min(1).max(100) });

@Controller("auth/keys")
export class KeysController {
  /** Returns the plaintext key exactly once; only the hash is stored. */
  @Post()
  async create(@Req() req: AuthedRequest, @Body() body: unknown) {
    const parsed = CreateKeySchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const orgId = await orgIdOf(req);
    const key = `acip_${randomBytes(24).toString("hex")}`;
    const [row] = await db
      .insert(apiKeys)
      .values({ orgId, name: parsed.data.name, keyHash: sha256(key) })
      .returning({ id: apiKeys.id, name: apiKeys.name, createdAt: apiKeys.createdAt });
    invalidateKeyCache();
    return { ...row, key };
  }

  @Get()
  async list(@Req() req: AuthedRequest) {
    const orgId = await orgIdOf(req);
    const keys = await db
      .select({
        id: apiKeys.id,
        name: apiKeys.name,
        scopes: apiKeys.scopes,
        createdAt: apiKeys.createdAt,
        revokedAt: apiKeys.revokedAt,
        lastUsedAt: apiKeys.lastUsedAt,
      })
      .from(apiKeys)
      .where(eq(apiKeys.orgId, orgId));
    return { keys };
  }

  @Delete(":id")
  async revoke(@Req() req: AuthedRequest, @Param("id") id: string) {
    const orgId = await orgIdOf(req);
    await db
      .update(apiKeys)
      .set({ revokedAt: new Date() })
      .where(and(eq(apiKeys.id, id), eq(apiKeys.orgId, orgId)));
    invalidateKeyCache();
    return { revoked: id };
  }
}
