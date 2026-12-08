import { prisma } from "@/config/prisma";
import { logActivity } from "@/services/activityLog.service";
import { revokeAllSessions, revokeSession, listActiveSessions } from "@/services/session.service";
import { isInternalEmail } from "@/services/settings.service";
import { AppError } from "@/middlewares/errorHandler";

export async function listUsers(params: { query?: string }) {
  return prisma.user.findMany({
    where: params.query
      ? { OR: [{ email: { contains: params.query } }, { displayName: { contains: params.query } }] }
      : undefined,
    orderBy: { createdAt: "desc" },
    select: {
      id: true, email: true, displayName: true, type: true, status: true, isAdmin: true,
      storageQuota: true, storageUsed: true, lastLoginAt: true, createdAt: true,
    },
  });
}

/** Invites a new internal collaborator ahead of their first login (optional — they can also just log in directly). */
export async function inviteUser(params: { adminId: string; email: string; displayName?: string }) {
  const email = params.email.trim().toLowerCase();
  if (!(await isInternalEmail(email))) {
    throw new AppError(400, "NOT_INTERNAL_DOMAIN", "Seules les adresses internes peuvent être invitées directement.");
  }

  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: { email, displayName: params.displayName ?? email.split("@")[0]!, type: "INTERNAL" },
  });

  await logActivity({ userId: params.adminId, action: "USER_CREATED", targetType: "User", targetId: user.id });
  return user;
}

export async function setUserStatus(params: { adminId: string; userId: string; status: "ACTIVE" | "DISABLED" }) {
  if (params.adminId === params.userId && params.status === "DISABLED") {
    throw new AppError(400, "CANNOT_DISABLE_SELF", "Vous ne pouvez pas désactiver votre propre compte.");
  }

  const user = await prisma.user.update({ where: { id: params.userId }, data: { status: params.status } });

  if (params.status === "DISABLED") {
    await revokeAllSessions(user.id);
  }

  await logActivity({
    userId: params.adminId,
    action: params.status === "ACTIVE" ? "USER_ENABLED" : "USER_DISABLED",
    targetType: "User",
    targetId: user.id,
  });
  return user;
}

export async function setUserAdmin(params: { adminId: string; userId: string; isAdmin: boolean }) {
  if (params.adminId === params.userId && !params.isAdmin) {
    throw new AppError(400, "CANNOT_DEMOTE_SELF", "Vous ne pouvez pas retirer vos propres droits d'administrateur.");
  }
  const user = await prisma.user.update({ where: { id: params.userId }, data: { isAdmin: params.isAdmin } });
  await logActivity({ userId: params.adminId, action: "USER_ROLE_CHANGED", targetType: "User", targetId: user.id, metadata: { isAdmin: params.isAdmin } });
  return user;
}

export async function setUserQuota(params: { adminId: string; userId: string; quotaBytes: bigint | null }) {
  const user = await prisma.user.update({ where: { id: params.userId }, data: { storageQuota: params.quotaBytes } });
  await logActivity({ userId: params.adminId, action: "USER_ROLE_CHANGED", targetType: "User", targetId: user.id, metadata: { storageQuota: params.quotaBytes?.toString() ?? null } });
  return user;
}

export async function listUserSessions(userId: string) {
  return listActiveSessions(userId);
}

export async function revokeUserSession(params: { adminId: string; userId: string; sessionId: string }) {
  const sessions = await listActiveSessions(params.userId);
  const target = sessions.find((s) => s.id === params.sessionId);
  if (!target) throw new AppError(404, "NOT_FOUND", "Session introuvable.");
  await revokeSession(params.sessionId);
  await logActivity({ userId: params.adminId, action: "SESSION_REVOKED", targetType: "UserSession", targetId: params.sessionId });
}

export async function listUserActivity(userId: string, limit = 100) {
  return prisma.activityLog.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: limit });
}
