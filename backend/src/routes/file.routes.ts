import { Router } from "express";
import { requireAuth } from "@/middlewares/auth";
import { upload } from "@/middlewares/upload";
import { asyncHandler } from "@/utils/asyncHandler";
import * as fileController from "@/controllers/file.controller";

export const fileRouter = Router();
fileRouter.use(requireAuth);

fileRouter.post("/upload", upload.array("files"), asyncHandler(fileController.uploadFiles));
fileRouter.get("/:fileId", asyncHandler(fileController.properties));
fileRouter.get("/:fileId/download", asyncHandler(fileController.download));
fileRouter.patch("/:fileId", asyncHandler(fileController.rename));
fileRouter.post("/:fileId/move", asyncHandler(fileController.move));
fileRouter.post("/:fileId/copy", asyncHandler(fileController.copy));
fileRouter.post("/:fileId/favorite", asyncHandler(fileController.favorite));
fileRouter.delete("/:fileId", asyncHandler(fileController.remove));
fileRouter.post("/:fileId/restore", asyncHandler(fileController.restore));
fileRouter.delete("/:fileId/purge", asyncHandler(fileController.purge));
