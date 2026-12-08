import { prisma } from "@/config/prisma";
import type { AccessLevel } from "@prisma/client";

const LEVEL_RANK: Record<AccessLevel, number> = { VIEWER: 1, EDITOR: 2, MANAGER: 3 };

export function levelAtLeast(have: AccessLevel | null, need: AccessLevel): boolean {
  if (!have) return false;
  return LEVEL_RANK[have] >= LEVEL_RANK[need];
}

/**
 * Resolves a user's effective access level on a folder:
 * 1. Ownership always wins (MANAGER).
 * 2. An explicit grant directly on this folder wins over anything inherited.
 * 3. Otherwise, walk the materialized path from the nearest ancestor to the root
 *    and use the first ancestor grant marked `inherited`.
 * 4. No grant found anywhere → null (no access). Never widen access by accident:
 *    a non-inherited ancestor grant does NOT propagate to children.
 */
export async function getEffectiveFolderAccess(userId: string, folderId: string): Promise<AccessLevel | null> {
  const folder = await prisma.folder.findUnique({ where: { id: folderId } });
  if (!folder) return null;
  if (folder.ownerId === userId) return "MANAGER";

  const direct = await prisma.folderPermission.findUnique({
    where: { folderId_subjectType_subjectId: { folderId, subjectType: "USER", subjectId: userId } },
  });
  if (direct) return direct.accessLevel;

  const ancestorIds = folder.path.split("/").filter(Boolean).reverse(); // nearest first
  if (ancestorIds.length === 0) return null;

  const grants = await prisma.folderPermission.findMany({
    where: { folderId: { in: ancestorIds }, subjectType: "USER", subjectId: userId, inherited: true },
  });
  if (grants.length === 0) return null;

  const grantsByFolderId = new Map(grants.map((g) => [g.folderId, g]));
  for (const ancestorId of ancestorIds) {
    const grant = grantsByFolderId.get(ancestorId);
    if (grant) return grant.accessLevel;
  }
  return null;
}

/**
 * A file's effective access is: explicit grant on the file itself (if any), else the
 * effective access of its parent folder (files always inherit their folder's permissions
 * when they have no grant of their own), else null.
 */
export async function getEffectiveFileAccess(userId: string, fileId: string): Promise<AccessLevel | null> {
  const file = await prisma.file.findUnique({ where: { id: fileId } });
  if (!file) return null;
  if (file.ownerId === userId) return "MANAGER";

  const direct = await prisma.filePermission.findUnique({
    where: { fileId_subjectType_subjectId: { fileId, subjectType: "USER", subjectId: userId } },
  });
  if (direct) return direct.accessLevel;

  if (file.folderId) return getEffectiveFolderAccess(userId, file.folderId);
  return null;
}

export class AccessDeniedError extends Error {
  constructor(message = "Vous n'avez pas les droits nécessaires sur cet élément.") {
    super(message);
  }
}

export async function requireFolderAccess(userId: string, folderId: string, need: AccessLevel): Promise<void> {
  const level = await getEffectiveFolderAccess(userId, folderId);
  if (!levelAtLeast(level, need)) throw new AccessDeniedError();
}

export async function requireFileAccess(userId: string, fileId: string, need: AccessLevel): Promise<void> {
  const level = await getEffectiveFileAccess(userId, fileId);
  if (!levelAtLeast(level, need)) throw new AccessDeniedError();
}
