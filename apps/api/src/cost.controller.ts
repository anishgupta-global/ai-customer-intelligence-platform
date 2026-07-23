import { Controller, Get, Req } from "@nestjs/common";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db, llmCalls } from "@acip/db";
import { env } from "@acip/shared";
import { orgIdOf, type AuthedRequest } from "./auth.guard";

@Controller("cost")
export class CostController {
  /** LLM spend summary for the org: today, 30-day total, per-model, daily series. */
  @Get()
  async summary(@Req() req: AuthedRequest) {
    const orgId = await orgIdOf(req);
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);

    const [{ today }] = await db
      .select({ today: sql<number>`coalesce(sum(${llmCalls.costUsd}), 0)::float` })
      .from(llmCalls)
      .where(and(eq(llmCalls.orgId, orgId), gte(llmCalls.createdAt, startOfDay)));
    const [{ total30d, calls30d, inTok, outTok }] = await db
      .select({
        total30d: sql<number>`coalesce(sum(${llmCalls.costUsd}), 0)::float`,
        calls30d: sql<number>`count(*)::int`,
        inTok: sql<number>`coalesce(sum(${llmCalls.inputTokens}), 0)::int`,
        outTok: sql<number>`coalesce(sum(${llmCalls.outputTokens}), 0)::int`,
      })
      .from(llmCalls)
      .where(
        and(
          eq(llmCalls.orgId, orgId),
          gte(llmCalls.createdAt, new Date(Date.now() - 30 * 86_400_000)),
        ),
      );
    const byModel = await db
      .select({
        model: llmCalls.model,
        cost: sql<number>`coalesce(sum(${llmCalls.costUsd}), 0)::float`,
        calls: sql<number>`count(*)::int`,
      })
      .from(llmCalls)
      .where(eq(llmCalls.orgId, orgId))
      .groupBy(llmCalls.model)
      .orderBy(desc(sql`sum(${llmCalls.costUsd})`));

    return {
      today,
      dailyBudgetUsd: env.LLM_DAILY_BUDGET_USD,
      budgetRemainingUsd:
        env.LLM_DAILY_BUDGET_USD > 0 ? Math.max(0, env.LLM_DAILY_BUDGET_USD - today) : null,
      last30d: { costUsd: total30d, calls: calls30d, inputTokens: inTok, outputTokens: outTok },
      byModel,
    };
  }
}
