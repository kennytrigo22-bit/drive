import { prisma } from "@/config/prisma";
import { generateToken, sha256Hex } from "@/utils/crypto";
import { getSettingNumber, SETTING_KEYS } from "@/services/settings.service";
import type { UserSession } from "@prisma/client";

const SESSION_COOKIE_NAME = "ed_session";
const CSRF_COOKIE_NAME = "ed_csrf";

export { SESSION_COOKIE_NAME, CSRF_COOKIE_NAME };

export async function createSession(params: {
  userId: string;
  userAgent?: string;
  ipAddress?: string;
}): Promise<{ session: UserSession; rawToken: string; csrfToken: string }> {
  const rawToken = generateToken(32);
  const csrfToken = generateToken(32);
  const maxDurationHours = await getSettingNumber(SETTING_KEYS.SESSION_MAX_DURATION_HOURS);
  const expiresAt = new Date(Date.now() + maxDurationHours * 60 * 60 * 1000);

  const session = await prisma.userSession.create({
    data: {
      userId: params.userId,
      tokenHash: sha256Hex(rawToken),
      csrfSecret: sha256Hex(csrfToken),
      userAgent: params.userAgent,
      ipAddress: params.ipAddress,
      expiresAt,
    },
  });

  return { session, rawToken, csrfToken };
}

/**
 * Looks up a session by its raw cookie token. Enforces the absolute 72h ceiling
 * (expiresAt is fixed at creation and never extended) and revocation.
 */
export async function getActiveSession(rawToken: string): Promise<UserSession | null> {
  const tokenHash = sha256Hex(rawToken);
  const session = await prisma.userSession.findUnique({ where: { tokenHash } });

  if (!session) return null;
  if (session.revokedAt) return null;
  if (session.expiresAt.getTime() < Date.now()) return null;

  // Touch last-seen without extending the absolute expiry.
  await prisma.userSession.update({
    where: { id: session.id },
    data: { lastSeenAt: new Date() },
  });

  return session;
}

export function verifyCsrfToken(session: UserSession, csrfToken: string | undefined): boolean {
  if (!csrfToken) return false;
  return sha256Hex(csrfToken) === session.csrfSecret;
}

export async function revokeSession(sessionId: string): Promise<void> {
  await prisma.userSession.update({ where: { id: sessionId }, data: { revokedAt: new Date() } });
}

export async function revokeAllOtherSessions(userId: string, keepSessionId: string): Promise<void> {
  await prisma.userSession.updateMany({
    where: { userId, id: { not: keepSessionId }, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function revokeAllSessions(userId: string): Promise<void> {
  await prisma.userSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
}

export async function listActiveSessions(userId: string): Promise<UserSession[]> {
  return prisma.userSession.findMany({
    where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { lastSeenAt: "desc" },
  });
}
