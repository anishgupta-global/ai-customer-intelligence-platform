import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { clusters, db, recommendations, writeAudit } from "@acip/db";
import { orgIdOf, type AuthedRequest } from "./auth.guard";
import { exportToGithub, exportToJira } from "./export.service";

const StatusSchema = z.object({ status: z.enum(["proposed", "accepted", "dismissed", "shipped"]) });
const ExportSchema = z.object({ target: z.enum(["github", "jira"]) });

@Controller("recommendations")
export class RecommendationsController {
  @Get()
  async list(@Req() req: AuthedRequest, @Query("status") status?: string) {
    const orgId = await orgIdOf(req);
    const where = status
      ? and(eq(recommendations.orgId, orgId), eq(recommendations.status, status))
      : eq(recommendations.orgId, orgId);
    const rows = await db
      .select({
        id: recommendations.id,
        clusterId: recommendations.clusterId,
        clusterTitle: clusters.title,
        problem: recommendations.problem,
        rootCause: recommendations.rootCause,
        affected: recommendations.affected,
        revenueRisk: recommendations.revenueRisk,
        recommendation: recommendations.recommendation,
        expectedImpact: recommendations.expectedImpact,
        confidence: recommendations.confidence,
        evidenceItemIds: recommendations.evidenceItemIds,
        status: recommendations.status,
        externalRefs: recommendations.externalRefs,
        updatedAt: recommendations.updatedAt,
      })
      .from(recommendations)
      .innerJoin(clusters, eq(recommendations.clusterId, clusters.id))
      .where(where)
      .orderBy(desc(recommendations.updatedAt))
      .limit(50);
    return { recommendations: rows };
  }

  @Patch(":id")
  async setStatus(@Req() req: AuthedRequest, @Param("id") id: string, @Body() body: unknown) {
    const parsed = StatusSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const orgId = await orgIdOf(req);
    const [row] = await db
      .update(recommendations)
      .set({ status: parsed.data.status })
      .where(and(eq(recommendations.id, id), eq(recommendations.orgId, orgId)))
      .returning({ id: recommendations.id, status: recommendations.status });
    if (!row) throw new NotFoundException("recommendation not found");
    return row;
  }

  /** Push a recommendation (with customer evidence) to GitHub Issues or Jira. */
  @Post(":id/export")
  async export(@Req() req: AuthedRequest, @Param("id") id: string, @Body() body: unknown) {
    const parsed = ExportSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const orgId = await orgIdOf(req);
    const [rec] = await db
      .select()
      .from(recommendations)
      .where(and(eq(recommendations.id, id), eq(recommendations.orgId, orgId)))
      .limit(1);
    if (!rec) throw new NotFoundException("recommendation not found");

    let url: string;
    try {
      url = parsed.data.target === "github" ? await exportToGithub(rec) : await exportToJira(rec);
    } catch (err) {
      throw new BadRequestException(String(err));
    }
    await db
      .update(recommendations)
      .set({ externalRefs: { ...(rec.externalRefs ?? {}), [parsed.data.target]: url } })
      .where(eq(recommendations.id, id));
    await writeAudit({
      orgId,
      action: `recommendation.export.${parsed.data.target}`,
      target: id,
      metadata: { url },
    });
    return { target: parsed.data.target, url };
  }
}
