import { createHash } from "node:crypto";
import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { and, eq, isNull, sql } from "drizzle-orm";
import { apiKeys, db, ensureDefaultOrg } from "@acip/db";
import { env } from "@acip/shared";

export type Scope = "read" | "write" | "admin";
const RANK: Record<Scope, number> = { read: 1, write: 2, admin: 3 };

export interface AuthedRequest {
  orgId?: string;
  scopes?: Scope[];
  headers: Record<string, string | string[] | undefined>;
  method?: string;
  path?: string;
  url?: string;
}

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

const OPEN_PATHS = ["/healthz", "/metrics", "/docs"];

/** Map a request to the minimum scope it requires. */
function requiredScope(method: string, path: string): Scope {
  const p = path.replace(/^\/v1/, "");
  if (p.startsWith("/admin") || p.startsWith("/auth/keys")) return "admin";
  if (p.startsWith("/connectors") && method !== "GET") return "admin";
  if (p.includes("/export")) return "admin";
  if (p.startsWith("/ingest")) return "write";
  if (p.startsWith("/recommendations") && method === "PATCH") return "write";
  if (method === "GET" || p.startsWith("/copilot")) return "read";
  return "write";
}

let keyCountCache: { count: number; at: number } | undefined;
async function orgKeysExist(): Promise<boolean> {
  if (keyCountCache && Date.now() - keyCountCache.at < 60_000) return keyCountCache.count > 0;
  const [{ count }] = (
    await db.execute(sql`SELECT count(*)::int AS count FROM api_keys WHERE revoked_at IS NULL`)
  ).rows as { count: number }[];
  keyCountCache = { count: Number(count), at: Date.now() };
  return Number(count) > 0;
}

export function invalidateKeyCache(): void {
  keyCountCache = undefined;
}

/**
 * Auth + tenancy + scope enforcement in one guard:
 * - org API keys (SHA-256 hashed at rest) resolve the request's org and scopes;
 * - the static env API_KEY maps to the default org with full admin scope;
 * - with no keys configured at all, the instance runs in open demo mode (admin).
 * Keys are accepted via `Authorization: Bearer` or `x-api-key` ONLY — never a
 * query parameter (which would leak into logs, proxies and referrers).
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const path = req.path ?? req.url ?? "";
    if (OPEN_PATHS.some((p) => path.startsWith(p))) return true;

    const auth = req.headers["authorization"];
    const bearer =
      typeof auth === "string" && auth.startsWith("Bearer ") ? auth.slice(7) : undefined;
    const headerKey = req.headers["x-api-key"];
    const provided = bearer ?? (typeof headerKey === "string" ? headerKey : undefined);

    let scopes: Scope[];
    if (provided) {
      if (env.API_KEY && provided === env.API_KEY) {
        req.orgId = await ensureDefaultOrg();
        scopes = ["admin"];
      } else {
        const [key] = await db
          .select({ id: apiKeys.id, orgId: apiKeys.orgId, scopes: apiKeys.scopes })
          .from(apiKeys)
          .where(and(eq(apiKeys.keyHash, sha256(provided)), isNull(apiKeys.revokedAt)))
          .limit(1);
        if (!key) throw new UnauthorizedException("invalid API key");
        req.orgId = key.orgId;
        scopes = key.scopes as Scope[];
        void db.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, key.id));
      }
    } else if (env.API_KEY || (await orgKeysExist())) {
      throw new UnauthorizedException("API key required");
    } else {
      req.orgId = await ensureDefaultOrg();
      scopes = ["admin"]; // open demo mode
    }

    req.scopes = scopes;
    const need = requiredScope(req.method ?? "GET", path);
    const max = Math.max(0, ...scopes.map((s) => RANK[s] ?? 0));
    if (max < RANK[need]) {
      throw new ForbiddenException(`requires "${need}" scope`);
    }
    return true;
  }
}

/** Org for the current request; the guard always sets it on protected routes. */
export async function orgIdOf(req: AuthedRequest): Promise<string> {
  return req.orgId ?? ensureDefaultOrg();
}
