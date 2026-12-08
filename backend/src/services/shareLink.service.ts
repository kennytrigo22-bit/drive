import { prisma } from "@/config/prisma";
import { requireFolderAccess, requireFileAccess } from "@/services/permission.service";
import { generateToken, sha256Hex, hashSecret, verifySecret } from "@/utils/crypto";
import { logActivity } from "@/services/activityLog.service";
import { AppError } from "@/middlewares/errorHandler";
import type { AccessLevel, ShareLink } from "@prisma/client";

const LOCKOUT_THRESHOLD = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

export async function createShareLink(params: {
  createdById: string;
  folderId?: string;
  fileId?: string;
  accessLevel: AccessLevel;
  allowDownload: boolean;
  expiresAt?: Date;
  password?: string;
}): Promise<{ link: ShareLink; rawToken: string }> {
  const { createdById, folderId, fileId } = params;
  if (!folderId && !fileId) throw new AppError(400, "INVALID_TARGET", "Un lien doit cibler un dossier ou un fichier.");
  if (folderId) await requireFolderAccess(createdById, folderId, "MANAGER");
  if (fileId) await requireFileAccess(createdById, fileId, "MANAGER");

  const rawToken = generateToken(32); // cryptographically random, never guessable
  const passwordHash = params.password ? await hashSecret(params.password) : undefined;

  const link = await prisma.shareLink.create({
    data: {
      folderId,
      fileId,
      tokenHash: sha256Hex(rawToken),
      accessLevel: params.accessLevel,
      allowDownload: params.allowDownload,
      expiresAt: params.expiresAt,
      passwordHash,
      createdById,
    },
  });

  await logActivity({
    userId: createdById,
    action: "SHARE_LINK_CREATED",
    folderId,
    fileId,
    targetType: "ShareLink",
    targetId: link.id,
  });

  return { link, rawToken };
}

export async function revokeShareLink(params: { userId: string; linkId: string }): Promise<void> {
  const link = await prisma.shareLink.findUniqueOrThrow({ where: { id: params.linkId } });
  if (link.folderId) await requireFolderAccess(params.userId, link.folderId, "MANAGER");
  if (link.fileId) await requireFileAccess(params.userId, link.fileId, "MANAGER");

  await prisma.shareLink.update({ where: { id: link.id }, data: { revokedAt: new Date() } });
  await logActivity({
    userId: params.userId,
    action: "SHARE_LINK_REVOKED",
    targetType: "ShareLink",
    targetId: link.id,
  });
}

export class ShareLinkError extends Error {
  constructor(public code: "NOT_FOUND" | "EXPIRED" | "PASSWORD_REQUIRED" | "INVALID_PASSWORD" | "LOCKED", message: string) {
    super(message);
  }
}

/** Resolves a public link by its raw token. Never reveals which failure reason beyond what's needed to proceed. */
export async function resolveShareLink(rawToken: string): Promise<ShareLink> {
  const link = await prisma.shareLink.findUnique({ where: { tokenHash: sha256Hex(rawToken) } });
  if (!link || link.revokedAt) throw new ShareLinkError("NOT_FOUND", "Ce lien n'existe pas ou a été révoqué.");
  if (link.expiresAt && link.expiresAt.getTime() < Date.now()) {
    throw new ShareLinkError("EXPIRED", "Ce lien a expiré.");
  }
  return link;
}

/**
 * Verifies a share link's optional password. Brute-force protection for links is
 * the HTTP-level rate limiter on the public access route (see share.routes.ts) —
 * unlike protected folders, a link has no per-resource lockout counter in the
 * schema, since the link itself can simply be revoked by its owner at any time.
 */
export async function verifyShareLinkPassword(linkId: string, password: string): Promise<void> {
  const link = await prisma.shareLink.findUniqueOrThrow({ where: { id: linkId } });
  if (!link.passwordHash) return;

  const valid = await verifySecret(link.passwordHash, password);
  if (!valid) throw new ShareLinkError("INVALID_PASSWORD", "Mot de passe incorrect.");
}

export async function touchShareLinkAccess(linkId: string): Promise<void> {
  await prisma.shareLink.update({
    where: { id: linkId },
    data: { accessCount: { increment: 1 }, lastAccessedAt: new Date() },
  });
  await logActivity({ action: "SHARE_LINK_ACCESSED", targetType: "ShareLink", targetId: linkId });
}

export async function listShareLinksFor(params: { userId: string; folderId?: string; fileId?: string }) {
  if (params.folderId) await requireFolderAccess(params.userId, params.folderId, "MANAGER");
  if (params.fileId) await requireFileAccess(params.userId, params.fileId, "MANAGER");

  return prisma.shareLink.findMany({
    where: { folderId: params.folderId, fileId: params.fileId, revokedAt: null },
    orderBy: { createdAt: "desc" },
  });
}

export const LOCK_CONFIG = { LOCKOUT_THRESHOLD, LOCKOUT_DURATION_MS };
