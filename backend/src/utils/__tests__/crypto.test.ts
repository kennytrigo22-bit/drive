import { describe, it, expect } from "vitest";
import {
  generateToken,
  generateOtpCode,
  sha256Hex,
  hashSecret,
  verifySecret,
  timingSafeEqual,
  generateStorageKey,
} from "@/utils/crypto";

describe("generateToken", () => {
  it("produces URL-safe, high-entropy tokens that never collide in practice", () => {
    const tokens = new Set(Array.from({ length: 200 }, () => generateToken(32)));
    expect(tokens.size).toBe(200);
    for (const token of tokens) {
      expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    }
  });
});

describe("generateOtpCode", () => {
  it("always pads to the requested length, including leading zeros", () => {
    for (let i = 0; i < 100; i++) {
      const code = generateOtpCode(6);
      expect(code).toHaveLength(6);
      expect(code).toMatch(/^\d{6}$/);
    }
  });

  it("never exceeds the requested length", () => {
    for (let i = 0; i < 200; i++) {
      const code = generateOtpCode(4);
      expect(Number(code)).toBeGreaterThanOrEqual(0);
      expect(Number(code)).toBeLessThan(10000);
    }
  });
});

describe("sha256Hex", () => {
  it("is deterministic and matches a known vector", () => {
    expect(sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  });

  it("produces different hashes for different inputs", () => {
    expect(sha256Hex("a")).not.toBe(sha256Hex("b"));
  });
});

describe("hashSecret / verifySecret", () => {
  it("round-trips correctly for the right secret", async () => {
    const hash = await hashSecret("123456");
    expect(await verifySecret(hash, "123456")).toBe(true);
  });

  it("rejects the wrong secret", async () => {
    const hash = await hashSecret("123456");
    expect(await verifySecret(hash, "000000")).toBe(false);
  });

  it("never throws on a malformed hash, just returns false", async () => {
    await expect(verifySecret("not-a-real-argon2-hash", "123456")).resolves.toBe(false);
  });

  it("never stores the secret itself in the hash", async () => {
    const hash = await hashSecret("super-secret-value");
    expect(hash).not.toContain("super-secret-value");
  });
});

describe("timingSafeEqual", () => {
  it("returns true for identical strings", () => {
    expect(timingSafeEqual("abc123", "abc123")).toBe(true);
  });

  it("returns false for different strings of the same length", () => {
    expect(timingSafeEqual("abc123", "abc124")).toBe(false);
  });

  it("returns false for different lengths without throwing", () => {
    expect(timingSafeEqual("short", "a-lot-longer-string")).toBe(false);
  });
});

describe("generateStorageKey", () => {
  it("is namespaced by year/month and never derived from user input", () => {
    const key = generateStorageKey();
    expect(key).toMatch(/^\d{4}\/\d{2}\/[0-9a-f-]{36}$/);
  });

  it("never repeats across calls", () => {
    const keys = new Set(Array.from({ length: 50 }, () => generateStorageKey()));
    expect(keys.size).toBe(50);
  });
});
