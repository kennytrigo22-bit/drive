import { prisma } from "@/config/prisma";
import { logActivity } from "@/services/activityLog.service";

export async function getStorageOverview() {
  const users = await prisma.user.findMany({
    select: { id: true, email: true, displayName: true, storageUsed: true, storageQuota: true },
    orderBy: { storageUsed: "desc" },
  });

  const totals = await prisma.file.aggregate({
    _sum: { sizeBytes: true },
    _count: true,
    where: { trashedAt: null },
  });

  return {
    users: users.map((u) => ({
      ...u,
      storageUsed: u.storageUsed.toString(),
      storageQuota: u.storageQuota?.toString() ?? null,
    })),
    totalFiles: totals._count,
    totalBytes: (totals._sum.sizeBytes ?? 0n).toString(),
  };
}

export async function listActiveShares() {
  const shares = await prisma.share.findMany({
    where: { recipients: { some: { status: { not: "REVOKED" } } } },
    include: {
      folder: { select: { id: true, name: true } },
      file: { select: { id: true, name: true } },
      createdBy: { select: { displayName: true, email: true } },
      recipients: { select: { email: true, status: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  return shares;
}

export async function listActiveShareLinks() {
  const links = await prisma.shareLink.findMany({
    where: { revokedAt: null },
    include: { createdBy: { select: { displayName: true, email: true } } },
    orderBy: { createdAt: "desc" },
  });

  const folderIds = links.map((l) => l.folderId).filter((id): id is string => Boolean(id));
  const fileIds = links.map((l) => l.fileId).filter((id): id is string => Boolean(id));
  const [folders, files] = await Promise.all([
    prisma.folder.findMany({ where: { id: { in: folderIds } }, select: { id: true, name: true } }),
    prisma.file.findMany({ where: { id: { in: fileIds } }, select: { id: true, name: true } }),
  ]);
  const folderById = new Map(folders.map((f) => [f.id, f]));
  const fileById = new Map(files.map((f) => [f.id, f]));

  return links.map((link) => ({
    ...link,
    folder: link.folderId ? folderById.get(link.folderId) ?? null : null,
    file: link.fileId ? fileById.get(link.fileId) ?? null : null,
  }));
}

export async function listProtectedFolders() {
  return prisma.protectedFolder.findMany({
    include: { folder: { select: { id: true, name: true, ownerId: true } } },
    orderBy: { createdAt: "desc" },
  });
}

export async function adminRevokeShareLink(params: { adminId: string; linkId: string }): Promise<void> {
  await prisma.shareLink.update({ where: { id: params.linkId }, data: { revokedAt: new Date() } });
  await logActivity({ userId: params.adminId, action: "SHARE_LINK_REVOKED", targetType: "ShareLink", targetId: params.linkId, metadata: { byAdmin: true } });
}

export async function adminRevokeShare(params: { adminId: string; shareId: string }): Promise<void> {
  const share = await prisma.share.findUniqueOrThrow({ where: { id: params.shareId }, include: { recipients: true } });

  for (const recipient of share.recipients) {
    if (!recipient.userId) continue;
    if (share.folderId) {
      await prisma.folderPermission.deleteMany({ where: { folderId: share.folderId, subjectType: "USER", subjectId: recipient.userId } });
    }
    if (share.fileId) {
      await prisma.filePermission.deleteMany({ where: { fileId: share.fileId, subjectType: "USER", subjectId: recipient.userId } });
    }
  }

  await prisma.shareRecipient.updateMany({ where: { shareId: share.id }, data: { status: "REVOKED" } });
  await logActivity({ userId: params.adminId, action: "SHARE_REVOKED", targetType: "Share", targetId: share.id, metadata: { byAdmin: true } });
}
