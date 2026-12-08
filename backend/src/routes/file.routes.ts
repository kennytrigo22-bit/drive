import { Router, type Request } from "express";
import { requireAuth } from "@/middlewares/auth";
import { upload } from "@/middlewares/upload";
import { requireFolderUnlocked } from "@/middlewares/folderProtection";
import { prisma } from "@/config/prisma";
import { asyncHandler } from "@/utils/asyncHandler";
import * as fileController from "@/controllers/file.controller";

export const fileRouter = Router();
fileRouter.use(requireAuth);

async function folderIdOfFile(req: Request): Promise<string | null> {
  if (!req.params.fileId) return null;
  const file = await prisma.file.findUnique({ where: { id: req.params.fileId } });
  return file?.folderId ?? null;
}

fileRouter.post("/upload", upload.array("files"), asyncHandler(fileController.uploadFiles));
fileRouter.get("/:fileId", requireFolderUnlocked(folderIdOfFile), asyncHandler(fileController.properties));
fileRouter.get("/:fileId/download", requireFolderUnlocked(folderIdOfFile), asyncHandler(fileController.download));
fileRouter.patch("/:fileId", asyncHandler(fileController.rename));
fileRouter.post("/:fileId/move", asyncHandler(fileController.move));
fileRouter.post("/:fileId/copy", asyncHandler(fileController.copy));
fileRouter.post("/:fileId/favorite", asyncHandler(fileController.favorite));
fileRouter.delete("/:fileId", asyncHandler(fileController.remove));
fileRouter.post("/:fileId/restore", asyncHandler(fileController.restore));
fileRouter.delete("/:fileId/purge", asyncHandler(fileController.purge));
