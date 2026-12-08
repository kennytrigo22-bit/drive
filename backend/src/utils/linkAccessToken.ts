import crypto from "crypto";
import { env } from "@/config/env";
import { timingSafeEqual } from "@/utils/crypto";

const TTL_MS = 24 * 60 * 60 * 1000;

function sign(payload: string): string {
  return crypto.createHmac("sha256", env.CSRF_SECRET).update(payload).digest("hex");
}

/** Cookie name is deterministic per link so a visitor can hold several unlocked links at once. */
export function linkUnlockCookieName(linkId: string): string {
  return `ed_link_${linkId.replace(/-/g, "")}`;
}

export function issueLinkAccessToken(linkId: string): string {
  const expiresAt = Date.now() + TTL_MS;
  return `${expiresAt}.${sign(`${linkId}:${expiresAt}`)}`;
}

export function isLinkAccessTokenValid(token: string | undefined, linkId: string): boolean {
  if (!token) return false;
  const [expiresAtStr, signature] = token.split(".");
  if (!expiresAtStr || !signature) return false;
  const expiresAt = Number(expiresAtStr);
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) return false;
  return timingSafeEqual(sign(`${linkId}:${expiresAt}`), signature);
}
