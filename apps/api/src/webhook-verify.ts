import { createHmac } from "node:crypto";
import { safeEqual } from "@acip/core";
import { env } from "@acip/shared";

export interface RawRequest {
  rawBody?: Buffer;
  headers: Record<string, string | string[] | undefined>;
}

const header = (req: RawRequest, name: string): string | undefined => {
  const v = req.headers[name.toLowerCase()];
  return Array.isArray(v) ? v[0] : v;
};

/**
 * Verify a webhook's authenticity for a given connector type. Returns true when
 * the signature checks out OR when no secret is configured for that type (in
 * which case the API-key guard is the protection). Returns false only when a
 * secret IS configured and the signature is missing/invalid.
 */
export function verifyWebhookSignature(type: string, req: RawRequest): boolean {
  const body = req.rawBody ?? Buffer.from("");

  if (type === "slack" && env.SLACK_SIGNING_SECRET) {
    const ts = header(req, "x-slack-request-timestamp");
    const sig = header(req, "x-slack-signature");
    if (!ts || !sig) return false;
    // Reject stale requests (>5 min) to prevent replay.
    if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
    const base = `v0:${ts}:${body.toString("utf8")}`;
    const expected = `v0=${createHmac("sha256", env.SLACK_SIGNING_SECRET).update(base).digest("hex")}`;
    return safeEqual(expected, sig);
  }

  if (env.WEBHOOK_HMAC_SECRET) {
    const sig = header(req, "x-signature") ?? header(req, "x-hub-signature-256");
    if (!sig) return false;
    const expected = createHmac("sha256", env.WEBHOOK_HMAC_SECRET).update(body).digest("hex");
    const provided = sig.replace(/^sha256=/, "");
    return safeEqual(expected, provided);
  }

  return true; // no signature configured → rely on API-key auth
}
