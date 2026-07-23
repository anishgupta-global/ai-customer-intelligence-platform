import IORedis from "ioredis";
import { env } from "./env";
import { logger } from "./logger";

let client: IORedis | undefined;
function redis(): IORedis {
  if (!client) {
    client = new IORedis(env.REDIS_URL, { maxRetriesPerRequest: null, enableOfflineQueue: false });
    client.on("error", (err) => logger.warn({ err: err.message }, "ratelimit redis error"));
  }
  return client;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  limit: number;
}

/**
 * Fixed-window rate limiter backed by Redis INCR + EXPIRE. Fails open if Redis
 * is unavailable — availability of the API matters more than perfect limiting.
 */
export async function rateLimit(key: string, limitPerMin: number): Promise<RateLimitResult> {
  const windowKey = `rl:${key}:${Math.floor(Date.now() / 60_000)}`;
  try {
    const count = await redis().incr(windowKey);
    if (count === 1) await redis().expire(windowKey, 70);
    return {
      allowed: count <= limitPerMin,
      remaining: Math.max(0, limitPerMin - count),
      limit: limitPerMin,
    };
  } catch {
    return { allowed: true, remaining: limitPerMin, limit: limitPerMin };
  }
}
