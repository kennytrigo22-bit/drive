import type { Request, Response } from "express";
import { z } from "zod";
import * as folderService from "@/services/folder.service";
import { requireFolderAccess } from "@/services/permission.service";
import { prisma } from "@/config/prisma";
import { AppError } from "@/middlewares/errorHandler";

const createSchema = z.object({ name: z.string().min(1), parentId: z.string().uuid().nullable().optional() });
const renameSchema = z.object({ name: z.string().min(1) });
const moveSchema = z.object({ newParentId: z.string().uuid().nullable() });

export async function create(req: Request, res: Response) {
  const body = createSchema.parse(req.body);
  const folder = await folderService.createFolder({
    userId: req.user!.id,
    name: body.name,
    parentId: body.parentId ?? null,
  });
  res.status(201).json({ folder });
}

export async function rename(req: Request, res: Response) {
  const folderId = z.string().uuid().parse(req.params.folderId);
  const body = renameSchema.parse(req.body);
  const folder = await folderService.renameFolder({ userId: req.user!.id, folderId, newName: body.name });
  res.json({ folder });
}

export async function move(req: Request, res: Response) {
  const folderId = z.string().uuid().parse(req.params.folderId);
  const body = moveSchema.parse(req.body);
  const folder = await folderService.moveFolder({ userId: req.user!.id, folderId, newParentId: body.newParentId });
  res.json({ folder });
}

export async function remove(req: Request, res: Response) {
  const folderId = z.string().uuid().parse(req.params.folderId);
  await folderService.deleteFolder({ userId: req.user!.id, folderId });
  res.json({ message: "Dossier déplacé vers la corbeille." });
}

export async function restore(req: Request, res: Response) {
  const folderId = z.string().uuid().parse(req.params.folderId);
  await folderService.restoreFolder({ userId: req.user!.id, folderId });
  res.json({ message: "Dossier restauré." });
}

export async function purge(req: Request, res: Response) {
  const folderId = z.string().uuid().parse(req.params.folderId);
  await folderService.purgeFolder({ userId: req.user!.id, folderId });
  res.json({ message: "Dossier supprimé définitivement." });
}

export async function list(req: Request, res: Response) {
  const parentId = req.query.parentId ? z.string().uuid().parse(req.query.parentId) : null;
  const result = await folderService.listFolderContents({ userId: req.user!.id, folderId: parentId });
  res.json(result);
}

export async function breadcrumb(req: Request, res: Response) {
  const folderId = z.string().uuid().parse(req.params.folderId);
  await requireFolderAccess(req.user!.id, folderId, "VIEWER");
  const trail = await folderService.getBreadcrumb(folderId);
  res.json({ breadcrumb: trail.map((f) => ({ id: f.id, name: f.name })) });
}

export async function favorite(req: Request, res: Response) {
  const folderId = z.string().uuid().parse(req.params.folderId);
  const { favorite: value } = z.object({ favorite: z.boolean() }).parse(req.body);
  await folderService.toggleFavoriteFolder(req.user!.id, folderId, value);
  res.json({ message: value ? "Ajouté aux favoris." : "Retiré des favoris." });
}

export async function properties(req: Request, res: Response) {
  const folderId = z.string().uuid().parse(req.params.folderId);
  await requireFolderAccess(req.user!.id, folderId, "VIEWER");
  const folder = await prisma.folder.findUnique({
    where: { id: folderId },
    include: { owner: { select: { displayName: true, email: true } }, _count: { select: { files: true, children: true } } },
  });
  if (!folder) throw new AppError(404, "NOT_FOUND", "Dossier introuvable.");
  res.json({ folder });
}
