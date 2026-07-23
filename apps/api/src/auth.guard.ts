import {
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { env } from "@acip/shared";

/**
 * Optional bearer auth: when API_KEY is set in the environment, every /v1
 * endpoint requires it via "Authorization: Bearer <key>" or "x-api-key".
 * /healthz stays open. Full multi-user auth (Auth.js + RBAC) is Phase 1.
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (!env.API_KEY) return true;
    const req = context.switchToHttp().getRequest<{
      headers: Record<string, string | string[] | undefined>;
      path?: string;
      url?: string;
    }>();
    if ((req.path ?? req.url ?? "").startsWith("/healthz")) return true;
    const auth = req.headers["authorization"];
    const bearer = typeof auth === "string" && auth.startsWith("Bearer ") ? auth.slice(7) : undefined;
    const headerKey = req.headers["x-api-key"];
    const provided = bearer ?? (typeof headerKey === "string" ? headerKey : undefined);
    if (provided !== env.API_KEY) throw new UnauthorizedException("invalid API key");
    return true;
  }
}
