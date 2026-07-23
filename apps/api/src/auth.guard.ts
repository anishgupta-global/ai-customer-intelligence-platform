import { createHash } from "node:crypto";
import {
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { and, eq, isNull, sql } from "drizzle-orm";
import { apiKeys, db, ensureDefaultOrg } from "@acip/db";
import { env } from "@acip/shared";

export interface AuthedRequest {
  orgId?: string;
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, unknown>;
  path?: string;
  url?: string;
}

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

const OPEN_PATHS = ["/healthz", "/metrics", "/docs"];

let keyCountCache: { count: number; at: number } | undefined;
async function orgKeysExist(): Promise<boolean> {
  if (keyCountCache && Date.now() - keyCountCache.at < 60_000) return keyCountCache.count > 0;
  const [{ count }] = (
    await db.execute(sql`SELECT count(*)::int AS count FROM api_keys WHERE revoked_at IS NULL`)
  ).rows as { count: number }[];
  keyCountCache = { count: Number(count), at: Date.now() };
  return Number(count) > 0;
}

/** Invalidate the auth cache after key create/revoke. */
export function invalidateKeyCache(): void {
  keyCountCache = undefined;
}

/**
 * Auth + tenancy in one guard:
 * - org API keys (hashed at rest) resolve the request's org;
 * - the static env API_KEY maps to the default org (bootstrap / single-tenant);
 * - with no keys configured at all, the instance runs in open demo mode.
 * Keys are accepted via Authorization: Bearer, x-api-key, or ?key= (for
 * webhook sources that cannot set headers).
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const path = req.path ?? req.url ?? "";
    if (OPEN_PATHS.some((p) => path.startsWith(p))) return true;

    const auth = req.headers["authorization"];
    const bearer = typeof auth === "string" && auth.startsWith("Bearer ") ? auth.slice(7) : undefined;
    const headerKey = req.headers["x-api-key"];
    const queryKey = typeof req.query?.key === "string" ? (req.query.key as string) : undefined;
    const provided = bearer ?? (typeof headerKey === "string" ? headerKey : undefined) ?? queryKey;

    if (provided) {
      if (env.API_KEY && provided === env.API_KEY) {
        req.orgId = await ensureDefaultOrg();
        return true;
      }
      const [key] = await db
        .select({ id: apiKeys.id, orgId: apiKeys.orgId })
        .from(apiKeys)
        .where(and(eq(apiKeys.keyHash, sha256(provided)), isNull(apiKeys.revokedAt)))
        .limit(1);
      if (key) {
        req.orgId = key.orgId;
        void db.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, key.id));
        return true;
      }
      throw new UnauthorizedException("invalid API key");
    }

    if (env.API_KEY || (await orgKeysExist())) {
      throw new UnauthorizedException("API key required");
    }
    req.orgId = await ensureDefaultOrg();
    return true;
  }
}

/** Org for the current request; the guard always sets it on protected routes. */
export async function orgIdOf(req: AuthedRequest): Promise<string> {
  return req.orgId ?? ensureDefaultOrg();
}
