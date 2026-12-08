import { prisma } from "@/config/prisma";
import { requireFolderAccess } from "@/services/permission.service";
import { logActivity } from "@/services/activityLog.service";
import { storage } from "@/services/storage.service";
import { AppError } from "@/middlewares/errorHandler";
import type { Folder } from "@prisma/client";

const RESERVED_NAME_CHARS = /[\\/:*?"<>|]/;

function assertValidName(name: string): void {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 255 || RESERVED_NAME_CHARS.test(trimmed)) {
    throw new AppError(400, "INVALID_NAME", "Nom de dossier invalide.");
  }
}

async function buildPath(parentId: string | null): Promise<string> {
  if (!parentId) return "/";
  const parent = await prisma.folder.findUnique({ where: { id: parentId } });
  if (!parent) throw new AppError(404, "PARENT_NOT_FOUND", "Dossier parent introuvable.");
  return `${parent.path}${parent.id}/`;
}

export async function createFolder(params: { userId: string; name: string; parentId: string | null }): Promise<Folder> {
  assertValidName(params.name);

  if (params.parentId) {
    await requireFolderAccess(params.userId, params.parentId, "EDITOR");
  }

  const path = await buildPath(params.parentId);
  const existing = await prisma.folder.findFirst({
    where: { parentId: params.parentId, name: params.name.trim(), ownerId: params.userId, trashedAt: null },
  });
  if (existing) throw new AppError(409, "NAME_CONFLICT", "Un dossier porte déjà ce nom ici.");

  const folder = await prisma.folder.create({
    data: { name: params.name.trim(), parentId: params.parentId, ownerId: params.userId, path },
  });

  await logActivity({ userId: params.userId, action: "FOLDER_CREATED", folderId: folder.id });
  return folder;
}

export async function renameFolder(params: { userId: string; folderId: string; newName: string }): Promise<Folder> {
  assertValidName(params.newName);
  await requireFolderAccess(params.userId, params.folderId, "EDITOR");

  const folder = await prisma.folder.update({
    where: { id: params.folderId },
    data: { name: params.newName.trim() },
  });

  await logActivity({ userId: params.userId, action: "FOLDER_RENAMED", folderId: folder.id });
  return folder;
}

/** Recomputes `path` for a folder and all of its descendants after a move. */
async function repathSubtree(folderId: string, newPath: string): Promise<void> {
  await prisma.folder.update({ where: { id: folderId }, data: { path: newPath } });
  const children = await prisma.folder.findMany({ where: { parentId: folderId } });
  for (const child of children) {
    await repathSubtree(child.id, `${newPath}${folderId}/`);
  }
}

export async function moveFolder(params: { userId: string; folderId: string; newParentId: string | null }): Promise<Folder> {
  const folder = await prisma.folder.findUniqueOrThrow({ where: { id: params.folderId } });
  await requireFolderAccess(params.userId, params.folderId, "EDITOR");

  if (params.newParentId) {
    await requireFolderAccess(params.userId, params.newParentId, "EDITOR");

    if (params.newParentId === params.folderId) {
      throw new AppError(400, "INVALID_MOVE", "Un dossier ne peut pas être déplacé dans lui-même.");
    }
    const target = await prisma.folder.findUniqueOrThrow({ where: { id: params.newParentId } });
    if (target.path.includes(`/${params.folderId}/`)) {
      throw new AppError(400, "INVALID_MOVE", "Un dossier ne peut pas être déplacé dans l'un de ses sous-dossiers.");
    }
  }

  const newPath = await buildPath(params.newParentId);
  const updated = await prisma.folder.update({
    where: { id: params.folderId },
    data: { parentId: params.newParentId },
  });
  await repathSubtree(updated.id, newPath);

  await logActivity({ userId: params.userId, action: "FOLDER_MOVED", folderId: folder.id });
  return updated;
}

export async function deleteFolder(params: { userId: string; folderId: string }): Promise<void> {
  await requireFolderAccess(params.userId, params.folderId, "EDITOR");
  await prisma.folder.update({ where: { id: params.folderId }, data: { trashedAt: new Date() } });
  await logActivity({ userId: params.userId, action: "FOLDER_DELETED", folderId: params.folderId });
}

export async function restoreFolder(params: { userId: string; folderId: string }): Promise<void> {
  await requireFolderAccess(params.userId, params.folderId, "EDITOR");
  await prisma.folder.update({ where: { id: params.folderId }, data: { trashedAt: null } });
  await logActivity({ userId: params.userId, action: "FOLDER_RESTORED", folderId: params.folderId });
}

/** Deletes every file's blob + DB rows and every sub-folder under `folderId`, recursively. */
async function purgeFolderContents(folderId: string): Promise<void> {
  const [childFolders, childFiles] = await Promise.all([
    prisma.folder.findMany({ where: { parentId: folderId } }),
    prisma.file.findMany({ where: { folderId } }),
  ]);

  for (const file of childFiles) {
    const versions = await prisma.fileVersion.findMany({ where: { fileId: file.id } });
    for (const version of versions) {
      await storage.delete(version.storageKey).catch(() => undefined);
    }
    await prisma.file.delete({ where: { id: file.id } });
    await prisma.user.update({ where: { id: file.ownerId }, data: { storageUsed: { decrement: file.sizeBytes } } });
  }

  for (const child of childFolders) {
    await purgeFolderContents(child.id);
    await prisma.folder.delete({ where: { id: child.id } });
  }
}

/** Permanently deletes a trashed folder and everything inside it. Irreversible. */
export async function purgeFolder(params: { userId: string; folderId: string }): Promise<void> {
  await requireFolderAccess(params.userId, params.folderId, "MANAGER");
  const folder = await prisma.folder.findUniqueOrThrow({ where: { id: params.folderId } });
  if (!folder.trashedAt) {
    throw new AppError(400, "NOT_TRASHED", "Seul un élément de la corbeille peut être supprimé définitivement.");
  }

  await purgeFolderContents(folder.id);
  await prisma.folder.delete({ where: { id: folder.id } });
  await logActivity({ userId: params.userId, action: "FOLDER_DELETED", metadata: { permanent: true, folderId: folder.id } });
}

export async function listFolderContents(params: { userId: string; folderId: string | null }) {
  if (params.folderId) {
    await requireFolderAccess(params.userId, params.folderId, "VIEWER");
  }

  // At the root ("Mon Drive"), scope strictly to items the user owns — this is a
  // private root per user, never a shared global listing. Shared items surface
  // separately under "Partagés avec moi" (see sharing.service.listSharedWithMe),
  // never interleaved here. Below the root, `requireFolderAccess` above already
  // proved the caller may see this folder, and children inherit that same
  // visibility regardless of which collaborator happens to own them.
  const ownerScope = params.folderId === null ? { ownerId: params.userId } : {};

  const [folders, files] = await Promise.all([
    prisma.folder.findMany({
      where: { parentId: params.folderId, trashedAt: null, ...ownerScope },
      orderBy: { name: "asc" },
    }),
    prisma.file.findMany({
      where: { folderId: params.folderId, trashedAt: null, ...ownerScope },
      orderBy: { name: "asc" },
    }),
  ]);

  return { folders, files };
}

export async function getBreadcrumb(folderId: string): Promise<Folder[]> {
  const folder = await prisma.folder.findUniqueOrThrow({ where: { id: folderId } });
  const ancestorIds = folder.path.split("/").filter(Boolean);
  const ancestors = ancestorIds.length
    ? await prisma.folder.findMany({ where: { id: { in: ancestorIds } } })
    : [];
  const byId = new Map(ancestors.map((f) => [f.id, f]));
  return [...ancestorIds.map((id) => byId.get(id)!).filter(Boolean), folder];
}

export async function toggleFavoriteFolder(userId: string, folderId: string, favorite: boolean): Promise<void> {
  await requireFolderAccess(userId, folderId, "VIEWER");
  if (favorite) {
    await prisma.favorite.upsert({
      where: { userId_folderId: { userId, folderId } },
      update: {},
      create: { userId, folderId },
    });
  } else {
    await prisma.favorite.deleteMany({ where: { userId, folderId } });
  }
}
