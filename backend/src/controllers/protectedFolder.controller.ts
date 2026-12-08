import type { Request, Response } from "express";
import { z } from "zod";
import * as protectedFolderService from "@/services/protectedFolder.service";
import { issueFolderUnlockToken } from "@/utils/folderUnlock";
import { AppError } from "@/middlewares/errorHandler";

const passwordSchema = z.object({ password: z.string().min(4).max(128) });

export async function setPassword(req: Request, res: Response) {
  const folderId = z.string().uuid().parse(req.params.folderId);
  const { password } = passwordSchema.parse(req.body);
  await protectedFolderService.setFolderPassword({ userId: req.user!.id, folderId, password });
  res.json({ message: "Mot de passe défini pour ce dossier." });
}

export async function removePassword(req: Request, res: Response) {
  const folderId = z.string().uuid().parse(req.params.folderId);
  await protectedFolderService.removeFolderPassword({ userId: req.user!.id, folderId });
  res.json({ message: "Protection par mot de passe retirée." });
}

export async function unlock(req: Request, res: Response) {
  const folderId = z.string().uuid().parse(req.params.folderId);
  const { password } = passwordSchema.parse(req.body);

  try {
    await protectedFolderService.verifyFolderPassword({ userId: req.user?.id, folderId, password });
  } catch (error) {
    if (error instanceof protectedFolderService.FolderPasswordError) {
      throw new AppError(error.code === "LOCKED" ? 423 : 401, error.code, error.message);
    }
    throw error;
  }

  const token = issueFolderUnlockToken(req.session!.id, folderId);
  res.json({ token, folderId });
}
