import type { Request, Response } from "express";
import { z } from "zod";
import * as fileService from "@/services/file.service";
import * as folderService from "@/services/folder.service";
import { storage } from "@/services/storage.service";
import { originalBaseName } from "@/middlewares/upload";
import { prisma } from "@/config/prisma";
import { AppError } from "@/middlewares/errorHandler";

const conflictSchema = z.enum(["rename", "replace", "error"]).default("rename");

export async function uploadFiles(req: Request, res: Response) {
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  if (files.length === 0) throw new AppError(400, "NO_FILES", "Aucun fichier reçu.");

  const folderId = req.body.folderId ? z.string().uuid().parse(req.body.folderId) : null;
  const onConflict = conflictSchema.parse(req.body.onConflict);
  // Per-file relative path when a whole folder tree is imported (webkitdirectory),
  // e.g. "ProjetX/Sous-dossier/fichier.pdf" — used to recreate the structure.
  const relativePaths: string[] = Array.isArray(req.body.relativePaths)
    ? req.body.relativePaths
    : req.body.relativePaths
      ? [req.body.relativePaths]
      : [];

  const results = [];
  const errors = [];

  for (let i = 0; i < files.length; i++) {
    const multerFile = files[i]!;
    const originalName = originalBaseName(multerFile.originalname);
    const relativePath = relativePaths[i];

    try {
      const targetFolderId = relativePath
        ? await ensureFolderPath({ userId: req.user!.id, baseFolderId: folderId, relativePath })
        : folderId;

      const file = await fileService.uploadFile({
        userId: req.user!.id,
        folderId: targetFolderId,
        originalName,
        tempPath: multerFile.path,
        declaredSizeBytes: multerFile.size,
        onConflict,
      });
      results.push(file);
    } catch (error) {
      errors.push({ fileName: originalName, message: error instanceof Error ? error.message : "Erreur inconnue" });
    }
  }

  res.status(207).json({ uploaded: results, errors });
}

/** Recreates the sub-folder structure implied by a dropped folder's relative path. */
async function ensureFolderPath(params: { userId: string; baseFolderId: string | null; relativePath: string }): Promise<string | null> {
  const segments = params.relativePath.split("/").filter(Boolean);
  segments.pop(); // drop the filename itself, keep only directory segments
  let currentParentId = params.baseFolderId;

  for (const segment of segments) {
    const existing = await prisma.folder.findFirst({
      where: { parentId: currentParentId, name: segment, ownerId: params.userId, trashedAt: null },
    });
    if (existing) {
      currentParentId = existing.id;
      continue;
    }
    const created = await folderService.createFolder({ userId: params.userId, name: segment, parentId: currentParentId });
    currentParentId = created.id;
  }

  return currentParentId;
}

export async function rename(req: Request, res: Response) {
  const fileId = z.string().uuid().parse(req.params.fileId);
  const { name } = z.object({ name: z.string().min(1) }).parse(req.body);
  const file = await fileService.renameFile({ userId: req.user!.id, fileId, newName: name });
  res.json({ file });
}

export async function move(req: Request, res: Response) {
  const fileId = z.string().uuid().parse(req.params.fileId);
  const { newFolderId } = z.object({ newFolderId: z.string().uuid().nullable() }).parse(req.body);
  const file = await fileService.moveFile({ userId: req.user!.id, fileId, newFolderId });
  res.json({ file });
}

export async function copy(req: Request, res: Response) {
  const fileId = z.string().uuid().parse(req.params.fileId);
  const { targetFolderId } = z.object({ targetFolderId: z.string().uuid().nullable() }).parse(req.body);
  const file = await fileService.copyFile({ userId: req.user!.id, fileId, targetFolderId });
  res.status(201).json({ file });
}

export async function remove(req: Request, res: Response) {
  const fileId = z.string().uuid().parse(req.params.fileId);
  await fileService.deleteFile({ userId: req.user!.id, fileId });
  res.json({ message: "Fichier déplacé vers la corbeille." });
}

export async function restore(req: Request, res: Response) {
  const fileId = z.string().uuid().parse(req.params.fileId);
  await fileService.restoreFile({ userId: req.user!.id, fileId });
  res.json({ message: "Fichier restauré." });
}

export async function purge(req: Request, res: Response) {
  const fileId = z.string().uuid().parse(req.params.fileId);
  await fileService.purgeFile({ userId: req.user!.id, fileId });
  res.json({ message: "Fichier supprimé définitivement." });
}

export async function favorite(req: Request, res: Response) {
  const fileId = z.string().uuid().parse(req.params.fileId);
  const { favorite: value } = z.object({ favorite: z.boolean() }).parse(req.body);
  await fileService.toggleFavoriteFile(req.user!.id, fileId, value);
  res.json({ message: value ? "Ajouté aux favoris." : "Retiré des favoris." });
}

export async function properties(req: Request, res: Response) {
  const fileId = z.string().uuid().parse(req.params.fileId);
  const file = await fileService.getFileForDownload(req.user!.id, fileId);
  res.json({
    file: {
      id: file.id, name: file.name, mimeType: file.mimeType, extension: file.extension,
      sizeBytes: file.sizeBytes.toString(), currentVersion: file.currentVersion,
      createdAt: file.createdAt, updatedAt: file.updatedAt,
    },
  });
}

/** Streams the private file through the backend — never a direct public URL. Supports HTTP Range for media/PDF scrubbing. */
export async function download(req: Request, res: Response) {
  const fileId = z.string().uuid().parse(req.params.fileId);
  const file = await fileService.getFileForDownload(req.user!.id, fileId);
  const totalSize = Number(file.sizeBytes);

  res.setHeader("Content-Type", file.mimeType);
  res.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`);
  res.setHeader("Accept-Ranges", "bytes");

  const rangeHeader = req.headers.range;
  if (rangeHeader) {
    const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
    const start = match?.[1] ? parseInt(match[1], 10) : 0;
    const end = match?.[2] ? parseInt(match[2], 10) : totalSize - 1;

    res.status(206);
    res.setHeader("Content-Range", `bytes ${start}-${end}/${totalSize}`);
    res.setHeader("Content-Length", end - start + 1);
    storage.createReadStream(file.storageKey, { start, end }).pipe(res);
    return;
  }

  res.setHeader("Content-Length", totalSize);
  storage.createReadStream(file.storageKey).pipe(res);
}
