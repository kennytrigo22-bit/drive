import type { Request, Response } from "express";
import { prisma } from "@/config/prisma";
import { getEffectiveFolderAccess, getEffectiveFileAccess } from "@/services/permission.service";
import type { ActivityAction } from "@prisma/client";

/**
 * Favorites are just a personal bookmark, not a permission grant — access to the
 * underlying folder/file can be revoked after it was favorited. Re-checking effective
 * access here (rather than trusting the Favorite row alone) keeps a stale favorite
 * from leaking the name of an item the user can no longer actually see.
 */
export async function listFavorites(req: Request, res: Response) {
  const userId = req.user!.id;
  const favorites = await prisma.favorite.findMany({
    where: { userId },
    include: { folder: true, file: true },
    orderBy: { createdAt: "desc" },
  });

  const folders = [];
  const files = [];

  for (const favorite of favorites) {
    if (favorite.folder && !favorite.folder.trashedAt) {
      const level = await getEffectiveFolderAccess(userId, favorite.folder.id);
      if (level) folders.push(favorite.folder);
    }
    if (favorite.file && !favorite.file.trashedAt) {
      const level = await getEffectiveFileAccess(userId, favorite.file.id);
      if (level) files.push(favorite.file);
    }
  }

  res.json({
    folders,
    files: files.map((f) => ({ ...f, sizeBytes: f.sizeBytes.toString() })),
  });
}

const RECENT_ACTIONS: ActivityAction[] = ["FILE_UPLOADED", "FILE_DOWNLOADED", "FILE_RENAMED", "FILE_MOVED"];
const RECENT_LIMIT = 30;

/** Files this user recently uploaded, opened, renamed or moved — most recent first. */
export async function listRecent(req: Request, res: Response) {
  const userId = req.user!.id;

  const logs = await prisma.activityLog.findMany({
    where: { userId, action: { in: RECENT_ACTIONS }, fileId: { not: null } },
    orderBy: { createdAt: "desc" },
    take: 200, // enough history to de-dupe down to RECENT_LIMIT distinct files
    select: { fileId: true },
  });

  const orderedFileIds: string[] = [];
  const seen = new Set<string>();
  for (const log of logs) {
    const fileId = log.fileId!;
    if (seen.has(fileId)) continue;
    seen.add(fileId);
    orderedFileIds.push(fileId);
    if (orderedFileIds.length >= RECENT_LIMIT) break;
  }

  const files = await prisma.file.findMany({ where: { id: { in: orderedFileIds }, trashedAt: null } });
  const fileById = new Map(files.map((f) => [f.id, f]));

  const ordered = [];
  for (const fileId of orderedFileIds) {
    const file = fileById.get(fileId);
    if (!file) continue; // trashed/deleted since, or never found
    const level = await getEffectiveFileAccess(userId, fileId);
    if (level) ordered.push(file);
  }

  res.json({ files: ordered.map((f) => ({ ...f, sizeBytes: f.sizeBytes.toString() })) });
}
