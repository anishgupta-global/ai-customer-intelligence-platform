import {
  HttpException,
  HttpStatus,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { env, rateLimit } from "@acip/shared";
import type { AuthedRequest } from "./auth.guard";

const OPEN_PATHS = ["/healthz", "/metrics", "/docs"];

/**
 * Per-identity fixed-window rate limiting. Copilot (an LLM-cost endpoint) gets
 * a tighter limit than the rest of the API. Identity is the API key when
 * present, else the client IP.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest & { ip?: string }>();
    const path = req.path ?? req.url ?? "";
    if (OPEN_PATHS.some((p) => path.startsWith(p))) return true;

    const auth = req.headers["authorization"];
    const bearer =
      typeof auth === "string" && auth.startsWith("Bearer ") ? auth.slice(7) : undefined;
    const headerKey = req.headers["x-api-key"];
    const identity =
      bearer ?? (typeof headerKey === "string" ? headerKey : undefined) ?? req.ip ?? "anon";

    const isCopilot = path.includes("/copilot");
    const limit = isCopilot ? env.COPILOT_RATE_LIMIT_PER_MIN : env.RATE_LIMIT_PER_MIN;
    const bucket = isCopilot ? "copilot" : "api";
    const result = await rateLimit(`${bucket}:${identity}`, limit);
    if (!result.allowed) {
      throw new HttpException(
        { statusCode: 429, error: "Too Many Requests", limit: result.limit },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }
}
