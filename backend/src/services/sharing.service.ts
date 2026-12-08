import { prisma } from "@/config/prisma";
import { env } from "@/config/env";
import { requireFolderAccess, requireFileAccess } from "@/services/permission.service";
import { sendShareNotificationEmail } from "@/services/mail.service";
import { logActivity } from "@/services/activityLog.service";
import { AppError } from "@/middlewares/errorHandler";
import type { AccessLevel, Share } from "@prisma/client";

function isInternalEmail(email: string): boolean {
  return email.toLowerCase().endsWith(`@${env.INTERNAL_EMAIL_DOMAIN.toLowerCase()}`);
}

async function findOrCreateUserForShare(email: string) {
  const normalized = email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: normalized } });
  if (existing) return existing;
  return prisma.user.create({
    data: {
      email: normalized,
      displayName: normalized.split("@")[0]!,
      type: isInternalEmail(normalized) ? "INTERNAL" : "EXTERNAL",
    },
  });
}

/**
 * Shares a folder or file with one or more e-mail addresses. For each recipient:
 * creates (or reuses) their account, records a ShareRecipient (this is what makes
 * an external address eligible to request an OTP at all — see auth.service), grants
 * the chosen access level, and e-mails a notification with a direct link.
 */
export async function createShare(params: {
  createdById: string;
  folderId?: string;
  fileId?: string;
  accessLevel: AccessLevel;
  recipientEmails: string[];
  message?: string;
}): Promise<Share> {
  const { createdById, folderId, fileId, accessLevel, recipientEmails, message } = params;

  if (!folderId && !fileId) throw new AppError(400, "INVALID_TARGET", "Un partage doit cibler un dossier ou un fichier.");
  if (folderId) await requireFolderAccess(createdById, folderId, "MANAGER");
  if (fileId) await requireFileAccess(createdById, fileId, "MANAGER");

  const sharer = await prisma.user.findUniqueOrThrow({ where: { id: createdById } });
  const itemName = await resolveItemName({ folderId, fileId });

  const share = await prisma.share.create({
    data: { folderId, fileId, accessLevel, message, createdById },
  });

  for (const rawEmail of recipientEmails) {
    const email = rawEmail.trim().toLowerCase();
    const recipientUser = await findOrCreateUserForShare(email);

    await prisma.shareRecipient.upsert({
      where: { shareId_email: { shareId: share.id, email } },
      update: { userId: recipientUser.id },
      create: { shareId: share.id, email, userId: recipientUser.id },
    });

    if (folderId) {
      await prisma.folderPermission.upsert({
        where: { folderId_subjectType_subjectId: { folderId, subjectType: "USER", subjectId: recipientUser.id } },
        update: { accessLevel },
        create: { folderId, subjectType: "USER", subjectId: recipientUser.id, accessLevel, inherited: true, grantedById: createdById },
      });
    }
    if (fileId) {
      await prisma.filePermission.upsert({
        where: { fileId_subjectType_subjectId: { fileId, subjectType: "USER", subjectId: recipientUser.id } },
        update: { accessLevel },
        create: { fileId, subjectType: "USER", subjectId: recipientUser.id, accessLevel, grantedById: createdById },
      });
    }

    const notification = await prisma.notification.create({
      data: {
        userId: recipientUser.id,
        type: folderId ? "NEW_FOLDER_SHARE" : "NEW_SHARE",
        title: `${sharer.displayName} a partagé "${itemName}" avec vous`,
        link: folderId ? `/drive/folders/${folderId}` : `/drive/files/${fileId}`,
      },
    });

    await sendShareNotificationEmail({
      to: email,
      itemName,
      sharedByName: sharer.displayName,
      accessLevel,
      message,
      link: `${env.APP_BASE_URL}${folderId ? `/folders/${folderId}` : `/files/${fileId}`}`,
      notificationId: notification.id,
    }).catch(() => undefined); // Email failures are logged on the notification, never block the share itself.

    await logActivity({
      userId: createdById,
      action: "SHARE_CREATED",
      folderId,
      fileId,
      targetType: "ShareRecipient",
      targetId: recipientUser.id,
      metadata: { email, accessLevel },
    });
  }

  return share;
}

async function resolveItemName(params: { folderId?: string; fileId?: string }): Promise<string> {
  if (params.folderId) {
    const folder = await prisma.folder.findUniqueOrThrow({ where: { id: params.folderId } });
    return folder.name;
  }
  const file = await prisma.file.findUniqueOrThrow({ where: { id: params.fileId! } });
  return file.name;
}

export async function revokeShare(params: { userId: string; shareId: string }): Promise<void> {
  const share = await prisma.share.findUniqueOrThrow({
    where: { id: params.shareId },
    include: { recipients: true },
  });

  if (share.folderId) await requireFolderAccess(params.userId, share.folderId, "MANAGER");
  if (share.fileId) await requireFileAccess(params.userId, share.fileId, "MANAGER");

  for (const recipient of share.recipients) {
    if (!recipient.userId) continue;
    if (share.folderId) {
      await prisma.folderPermission.deleteMany({
        where: { folderId: share.folderId, subjectType: "USER", subjectId: recipient.userId },
      });
    }
    if (share.fileId) {
      await prisma.filePermission.deleteMany({
        where: { fileId: share.fileId, subjectType: "USER", subjectId: recipient.userId },
      });
    }
  }

  await prisma.shareRecipient.updateMany({ where: { shareId: share.id }, data: { status: "REVOKED" } });
  await logActivity({
    userId: params.userId,
    action: "SHARE_REVOKED",
    folderId: share.folderId ?? undefined,
    fileId: share.fileId ?? undefined,
    targetType: "Share",
    targetId: share.id,
  });
}

export async function listSharedByMe(userId: string) {
  return prisma.share.findMany({
    where: { createdById: userId },
    include: {
      folder: { select: { id: true, name: true } },
      file: { select: { id: true, name: true } },
      recipients: { select: { email: true, status: true, acceptedAt: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

/**
 * "Partagés avec moi" — top-level items where the user holds a grant but does not
 * own the item, surfaced as standalone entries rather than nested under the owner's
 * own tree. Only direct grants count here (an inherited sub-folder appears once you
 * open its shared ancestor, not duplicated at this top level).
 */
export async function listSharedWithMe(userId: string) {
  const [folderGrants, fileGrants] = await Promise.all([
    prisma.folderPermission.findMany({
      where: { subjectType: "USER", subjectId: userId, folder: { ownerId: { not: userId }, trashedAt: null } },
      include: { folder: { include: { owner: { select: { displayName: true, email: true } } } } },
    }),
    prisma.filePermission.findMany({
      where: { subjectType: "USER", subjectId: userId, file: { ownerId: { not: userId }, trashedAt: null } },
      include: { file: { include: { owner: { select: { displayName: true, email: true } } } } },
    }),
  ]);

  return {
    folders: folderGrants.map((g) => ({ ...g.folder, accessLevel: g.accessLevel })),
    files: fileGrants.map((g) => ({ ...g.file, sizeBytes: g.file.sizeBytes.toString(), accessLevel: g.accessLevel })),
  };
}
