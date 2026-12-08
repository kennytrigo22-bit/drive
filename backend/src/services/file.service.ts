import path from "path";
import fsp from "fs/promises";
import { prisma } from "@/config/prisma";
import { requireFolderAccess, requireFileAccess } from "@/services/permission.service";
import { storage } from "@/services/storage.service";
import { validateUploadedFile, FileValidationError } from "@/utils/fileValidation";
import { getExtension } from "@/utils/fileTypes";
import { generateStorageKey } from "@/utils/crypto";
import { logActivity } from "@/services/activityLog.service";
import { AppError } from "@/middlewares/errorHandler";
import mime from "mime-types";
import type { File } from "@prisma/client";

export type ConflictStrategy = "rename" | "replace" | "error";

async function assertQuota(userId: string, incomingBytes: number): Promise<void> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.storageQuota === null) return;
  if (BigInt(user.storageUsed) + BigInt(incomingBytes) > BigInt(user.storageQuota)) {
    throw new AppError(413, "QUOTA_EXCEEDED", "Quota de stockage dépassé.");
  }
}

async function incrementStorageUsed(userId: string, deltaBytes: bigint): Promise<void> {
  await prisma.user.update({ where: { id: userId }, data: { storageUsed: { increment: deltaBytes } } });
}

async function resolveNameConflict(params: {
  folderId: string | null;
  ownerId: string;
  desiredName: string;
}): Promise<string> {
  const ext = path.extname(params.desiredName);
  const base = path.basename(params.desiredName, ext);
  let candidate = params.desiredName;
  let n = 2;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const existing = await prisma.file.findFirst({
      where: { folderId: params.folderId, ownerId: params.ownerId, name: candidate, trashedAt: null },
    });
    if (!existing) return candidate;
    candidate = `${base} (${n})${ext}`;
    n += 1;
  }
}

export async function uploadFile(params: {
  userId: string;
  folderId: string | null;
  originalName: string;
  tempPath: string;
  declaredSizeBytes: number;
  onConflict?: ConflictStrategy;
}): Promise<File> {
  const { userId, folderId, originalName, tempPath } = params;
  const onConflict = params.onConflict ?? "rename";

  if (folderId) {
    await requireFolderAccess(userId, folderId, "EDITOR");
  }

  try {
    await validateUploadedFile({ originalName, tempPath });
  } catch (error) {
    await fsp.rm(tempPath, { force: true }).catch(() => undefined);
    if (error instanceof FileValidationError) {
      throw new AppError(422, "INVALID_FILE", error.message);
    }
    throw error;
  }

  await assertQuota(userId, params.declaredSizeBytes);

  const existing = await prisma.file.findFirst({
    where: { folderId, ownerId: userId, name: originalName, trashedAt: null },
  });

  if (existing && onConflict === "error") {
    throw new AppError(409, "NAME_CONFLICT", "Un fichier porte déjà ce nom ici.");
  }

  const storageKey = generateStorageKey();
  const { sizeBytes, checksum } = await storage.saveFromLocalPath(storageKey, tempPath);
  const ext = getExtension(originalName);
  const mimeType = mime.lookup(ext) || "application/octet-stream";

  if (existing && onConflict === "replace") {
    const nextVersion = existing.currentVersion + 1;
    await prisma.fileVersion.create({
      data: {
        fileId: existing.id,
        versionNo: nextVersion,
        storageKey,
        sizeBytes,
        checksum,
        createdById: userId,
      },
    });
    const updated = await prisma.file.update({
      where: { id: existing.id },
      data: { storageKey, sizeBytes, checksum, currentVersion: nextVersion, mimeType, updatedAt: new Date() },
    });
    await incrementStorageUsed(userId, BigInt(sizeBytes));
    await logActivity({ userId, action: "FILE_UPLOADED", fileId: updated.id, metadata: { version: nextVersion } });
    return updated;
  }

  const finalName = existing && onConflict === "rename"
    ? await resolveNameConflict({ folderId, ownerId: userId, desiredName: originalName })
    : originalName;

  const file = await prisma.file.create({
    data: {
      name: finalName,
      folderId,
      ownerId: userId,
      mimeType,
      extension: ext,
      sizeBytes,
      storageKey,
      checksum,
      currentVersion: 1,
    },
  });

  await prisma.fileVersion.create({
    data: { fileId: file.id, versionNo: 1, storageKey, sizeBytes, checksum, createdById: userId },
  });

  await incrementStorageUsed(userId, BigInt(sizeBytes));
  await logActivity({ userId, action: "FILE_UPLOADED", fileId: file.id });
  return file;
}

export async function renameFile(params: { userId: string; fileId: string; newName: string }): Promise<File> {
  await requireFileAccess(params.userId, params.fileId, "EDITOR");
  const file = await prisma.file.update({ where: { id: params.fileId }, data: { name: params.newName.trim() } });
  await logActivity({ userId: params.userId, action: "FILE_RENAMED", fileId: file.id });
  return file;
}

export async function moveFile(params: { userId: string; fileId: string; newFolderId: string | null }): Promise<File> {
  await requireFileAccess(params.userId, params.fileId, "EDITOR");
  if (params.newFolderId) {
    await requireFolderAccess(params.userId, params.newFolderId, "EDITOR");
  }
  const file = await prisma.file.update({ where: { id: params.fileId }, data: { folderId: params.newFolderId } });
  await logActivity({ userId: params.userId, action: "FILE_MOVED", fileId: file.id });
  return file;
}

export async function copyFile(params: { userId: string; fileId: string; targetFolderId: string | null }): Promise<File> {
  await requireFileAccess(params.userId, params.fileId, "VIEWER");
  if (params.targetFolderId) {
    await requireFolderAccess(params.userId, params.targetFolderId, "EDITOR");
  }

  const source = await prisma.file.findUniqueOrThrow({ where: { id: params.fileId } });
  const newStorageKey = generateStorageKey();
  const sourceStream = storage.createReadStream(source.storageKey);
  const { sizeBytes, checksum } = await storage.save(newStorageKey, sourceStream);

  const finalName = await resolveNameConflict({
    folderId: params.targetFolderId,
    ownerId: params.userId,
    desiredName: source.name,
  });

  await assertQuota(params.userId, sizeBytes);

  const copy = await prisma.file.create({
    data: {
      name: finalName,
      folderId: params.targetFolderId,
      ownerId: params.userId,
      mimeType: source.mimeType,
      extension: source.extension,
      sizeBytes,
      storageKey: newStorageKey,
      checksum,
      currentVersion: 1,
    },
  });
  await prisma.fileVersion.create({
    data: { fileId: copy.id, versionNo: 1, storageKey: newStorageKey, sizeBytes, checksum, createdById: params.userId },
  });
  await incrementStorageUsed(params.userId, BigInt(sizeBytes));
  return copy;
}

export async function deleteFile(params: { userId: string; fileId: string }): Promise<void> {
  await requireFileAccess(params.userId, params.fileId, "EDITOR");
  await prisma.file.update({ where: { id: params.fileId }, data: { trashedAt: new Date() } });
  await logActivity({ userId: params.userId, action: "FILE_DELETED", fileId: params.fileId });
}

export async function restoreFile(params: { userId: string; fileId: string }): Promise<void> {
  await requireFileAccess(params.userId, params.fileId, "EDITOR");
  await prisma.file.update({ where: { id: params.fileId }, data: { trashedAt: null } });
  await logActivity({ userId: params.userId, action: "FILE_RESTORED", fileId: params.fileId });
}

/** Permanently deletes a trashed file's blob + DB rows and frees its quota. */
export async function purgeFile(params: { userId: string; fileId: string }): Promise<void> {
  await requireFileAccess(params.userId, params.fileId, "MANAGER");
  const file = await prisma.file.findUniqueOrThrow({ where: { id: params.fileId } });
  if (!file.trashedAt) {
    throw new AppError(400, "NOT_TRASHED", "Seul un élément de la corbeille peut être supprimé définitivement.");
  }

  const versions = await prisma.fileVersion.findMany({ where: { fileId: file.id } });
  for (const version of versions) {
    await storage.delete(version.storageKey).catch(() => undefined);
  }
  await prisma.file.delete({ where: { id: file.id } });
  await incrementStorageUsed(file.ownerId, -BigInt(file.sizeBytes));
}

export async function toggleFavoriteFile(userId: string, fileId: string, favorite: boolean): Promise<void> {
  await requireFileAccess(userId, fileId, "VIEWER");
  if (favorite) {
    await prisma.favorite.upsert({
      where: { userId_fileId: { userId, fileId } },
      update: {},
      create: { userId, fileId },
    });
  } else {
    await prisma.favorite.deleteMany({ where: { userId, fileId } });
  }
}

export async function getFileForDownload(userId: string, fileId: string, needDownloadRight = false): Promise<File> {
  await requireFileAccess(userId, fileId, "VIEWER");
  const file = await prisma.file.findUniqueOrThrow({ where: { id: fileId } });
  if (file.trashedAt) throw new AppError(404, "NOT_FOUND", "Fichier introuvable.");
  if (needDownloadRight) {
    // Download permission is currently tied to VIEWER+ access on the item itself;
    // share-link-level "allowDownload" restrictions are enforced in the share routes.
  }
  await logActivity({ userId, action: "FILE_DOWNLOADED", fileId: file.id });
  return file;
}
