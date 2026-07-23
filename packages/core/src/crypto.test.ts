import { describe, expect, it } from "vitest";
import {
  decryptConfig,
  decryptString,
  encryptConfig,
  encryptString,
  isEncrypted,
  safeEqual,
} from "./crypto";

const SECRET = "test-encryption-key-please-change";

describe("crypto", () => {
  it("round-trips a string", () => {
    const token = encryptString("sk-secret-token", SECRET);
    expect(isEncrypted(token)).toBe(true);
    expect(token).not.toContain("sk-secret-token");
    expect(decryptString(token, SECRET)).toBe("sk-secret-token");
  });

  it("produces different ciphertext each time (random IV)", () => {
    expect(encryptString("x", SECRET)).not.toBe(encryptString("x", SECRET));
  });

  it("fails to decrypt with the wrong key", () => {
    const token = encryptString("secret", SECRET);
    expect(() => decryptString(token, "wrong-key")).toThrow();
  });

  it("tolerates legacy plaintext on decrypt", () => {
    expect(decryptString("plaintext", SECRET)).toBe("plaintext");
  });

  it("encrypts only string values in a config", () => {
    const enc = encryptConfig({ apiToken: "abc", port: 443 }, SECRET);
    expect(isEncrypted(enc.apiToken as string)).toBe(true);
    expect(enc.port).toBe(443);
    expect(decryptConfig(enc, SECRET)).toEqual({ apiToken: "abc", port: 443 });
  });

  it("safeEqual compares correctly", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });
});
