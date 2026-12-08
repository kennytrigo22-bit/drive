import { prisma } from "@/config/prisma";
import { requireFolderAccess } from "@/services/permission.service";
import { hashSecret, verifySecret } from "@/utils/crypto";
import { logActivity } from "@/services/activityLog.service";

const MAX_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

export class FolderPasswordError extends Error {
  constructor(public code: "LOCKED" | "INVALID", message: string) {
    super(message);
  }
}

export async function setFolderPassword(params: { userId: string; folderId: string; password: string }): Promise<void> {
  await requireFolderAccess(params.userId, params.folderId, "MANAGER");
  const passwordHash = await hashSecret(params.password);

  await prisma.protectedFolder.upsert({
    where: { folderId: params.folderId },
    update: { passwordHash, failedAttempts: 0, lockedUntil: null },
    create: { folderId: params.folderId, passwordHash, setById: params.userId },
  });

  await logActivity({ userId: params.userId, action: "FOLDER_PASSWORD_SET", folderId: params.folderId });
}

export async function removeFolderPassword(params: { userId: string; folderId: string }): Promise<void> {
  await requireFolderAccess(params.userId, params.folderId, "MANAGER");
  await prisma.protectedFolder.deleteMany({ where: { folderId: params.folderId } });
  await logActivity({ userId: params.userId, action: "FOLDER_PASSWORD_REMOVED", folderId: params.folderId });
}

/**
 * Verifies a protected folder's password. This is an ADDITIONAL gate on top of the
 * normal permission check — it never substitutes for it. Callers must still pass
 * `requireFolderAccess` separately; this only answers "did they also know the
 * folder's extra password".
 */
export async function verifyFolderPassword(params: {
  userId?: string;
  folderId: string;
  password: string;
}): Promise<void> {
  const protection = await prisma.protectedFolder.findUnique({ where: { folderId: params.folderId } });
  if (!protection) return; // Not protected — nothing to verify.

  if (protection.lockedUntil && protection.lockedUntil.getTime() > Date.now()) {
    throw new FolderPasswordError("LOCKED", "Trop de tentatives. Réessayez plus tard.");
  }

  const valid = await verifySecret(protection.passwordHash, params.password);

  if (!valid) {
    const nextAttempts = protection.failedAttempts + 1;
    const lockedUntil = nextAttempts >= MAX_ATTEMPTS ? new Date(Date.now() + LOCKOUT_DURATION_MS) : null;
    await prisma.protectedFolder.update({
      where: { folderId: params.folderId },
      data: { failedAttempts: lockedUntil ? 0 : nextAttempts, lockedUntil },
    });
    await logActivity({ userId: params.userId, action: "FOLDER_PASSWORD_FAILED", folderId: params.folderId });
    throw new FolderPasswordError("INVALID", "Mot de passe incorrect.");
  }

  await prisma.protectedFolder.update({ where: { folderId: params.folderId }, data: { failedAttempts: 0, lockedUntil: null } });
}

export async function isFolderProtected(folderId: string): Promise<boolean> {
  const protection = await prisma.protectedFolder.findUnique({ where: { folderId } });
  return Boolean(protection);
}

/** All protected folders in the chain from root down to (and including) `folderId`. */
export async function getProtectedAncestorIds(folderId: string): Promise<string[]> {
  const folder = await prisma.folder.findUniqueOrThrow({ where: { id: folderId } });
  const chainIds = [...folder.path.split("/").filter(Boolean), folder.id];
  const protections = await prisma.protectedFolder.findMany({ where: { folderId: { in: chainIds } } });
  return protections.map((p) => p.folderId);
}
