import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "./client";
import { auditLog, llmCalls } from "./schema";

export interface LlmUsageRecord {
  orgId: string;
  kind: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  latencyMs?: number;
}

export async function recordLlmCall(rec: LlmUsageRecord): Promise<void> {
  await db.insert(llmCalls).values(rec);
}

/** Total LLM spend (USD) for an org since midnight UTC today. */
export async function dailySpendUsd(orgId: string): Promise<number> {
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(${llmCalls.costUsd}), 0)::float` })
    .from(llmCalls)
    .where(and(eq(llmCalls.orgId, orgId), gte(llmCalls.createdAt, startOfDay)));
  return row?.total ?? 0;
}

export async function writeAudit(entry: {
  orgId: string;
  actor?: string;
  action: string;
  target?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  await db.insert(auditLog).values(entry);
}
