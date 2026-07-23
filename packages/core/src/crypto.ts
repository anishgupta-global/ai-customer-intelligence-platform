import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

const ALGO = "aes-256-gcm";
const PREFIX = "enc:v1:";

/** Derive a stable 32-byte key from an arbitrary-length secret. */
function deriveKey(secret: string): Buffer {
  return createHash("sha256").update(secret).digest();
}

/**
 * Encrypt a UTF-8 string with AES-256-GCM. Output is a self-describing token
 * `enc:v1:<base64(iv|authTag|ciphertext)>` so decryption needs only the key.
 */
export function encryptString(plaintext: string, secret: string): string {
  const key = deriveKey(secret);
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGO, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return PREFIX + Buffer.concat([iv, authTag, ciphertext]).toString("base64");
}

export function isEncrypted(value: string): boolean {
  return value.startsWith(PREFIX);
}

export function decryptString(token: string, secret: string): string {
  if (!isEncrypted(token)) return token; // tolerate legacy plaintext during migration
  const raw = Buffer.from(token.slice(PREFIX.length), "base64");
  const iv = raw.subarray(0, 12);
  const authTag = raw.subarray(12, 28);
  const ciphertext = raw.subarray(28);
  const decipher = createDecipheriv(ALGO, deriveKey(secret), iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

/** Encrypt every value in a config object; keys stay in cleartext for readability. */
export function encryptConfig(
  config: Record<string, unknown>,
  secret: string,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(config)) {
    out[k] = typeof v === "string" ? encryptString(v, secret) : v;
  }
  return out;
}

export function decryptConfig(
  config: Record<string, unknown>,
  secret: string,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(config)) {
    out[k] = typeof v === "string" && isEncrypted(v) ? decryptString(v, secret) : v;
  }
  return out;
}

/** Constant-time comparison for signatures/secrets. */
export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}
