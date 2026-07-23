import { env } from "@acip/shared";
import { DEFAULT_WEIGHTS } from "@acip/core";
import { db } from "./client";
import { organizations, scoringConfigs } from "./schema";

let cachedOrgId: string | undefined;

/** v0.1 runs single-tenant: everything belongs to one default org, created on demand. */
export async function ensureDefaultOrg(): Promise<string> {
  if (cachedOrgId) return cachedOrgId;
  const existing = await db.select().from(organizations).limit(1);
  if (existing.length > 0) {
    cachedOrgId = existing[0].id;
    return cachedOrgId;
  }
  const [org] = await db
    .insert(organizations)
    .values({ name: env.DEFAULT_ORG_NAME })
    .returning();
  await db.insert(scoringConfigs).values({
    orgId: org.id,
    name: "default",
    weights: DEFAULT_WEIGHTS as unknown as Record<string, number>,
  });
  cachedOrgId = org.id;
  return cachedOrgId;
}
