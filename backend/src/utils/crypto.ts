import crypto from "crypto";
import argon2 from "argon2";

/** Cryptographically secure random token, URL-safe, for session/share-link tokens. */
export function generateToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

/** Cryptographically secure numeric OTP code of the given length (no leading-zero bias). */
export function generateOtpCode(length: number): string {
  const max = 10 ** length;
  const value = crypto.randomInt(0, max);
  return value.toString().padStart(length, "0");
}

/** SHA-256 hash, hex-encoded — used for lookups of high-entropy tokens (sessions, share links). */
export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

/** Argon2id hash — used for low-entropy secrets a human can guess (OTP codes, folder passwords). */
export async function hashSecret(value: string): Promise<string> {
  return argon2.hash(value, { type: argon2.argon2id });
}

export async function verifySecret(hash: string, value: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, value);
  } catch {
    return false;
  }
}

/** Constant-time string comparison, for CSRF token checks. */
export function timingSafeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/** Generates a random internal storage key (never derived from the user-supplied filename). */
export function generateStorageKey(): string {
  const now = new Date();
  const datePart = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  return `${datePart}/${crypto.randomUUID()}`;
}
