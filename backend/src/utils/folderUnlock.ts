import crypto from "crypto";
import { env } from "@/config/env";
import { timingSafeEqual } from "@/utils/crypto";

// Independent of the session's own 72h ceiling: an unlock only needs to survive
// a single working session on the protected folder, not the whole login.
const UNLOCK_TTL_MS = 2 * 60 * 60 * 1000;

function sign(payload: string): string {
  return crypto.createHmac("sha256", env.CSRF_SECRET).update(payload).digest("hex");
}

/** Issues a signed, time-boxed token proving this session already supplied the folder's password. */
export function issueFolderUnlockToken(sessionId: string, folderId: string): string {
  const expiresAt = Date.now() + UNLOCK_TTL_MS;
  const payload = `${sessionId}:${folderId}:${expiresAt}`;
  return `${expiresAt}.${sign(payload)}`;
}

export function isFolderUnlockTokenValid(token: string, sessionId: string, folderId: string): boolean {
  const [expiresAtStr, signature] = token.split(".");
  if (!expiresAtStr || !signature) return false;

  const expiresAt = Number(expiresAtStr);
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) return false;

  const expectedSignature = sign(`${sessionId}:${folderId}:${expiresAt}`);
  return timingSafeEqual(expectedSignature, signature);
}
