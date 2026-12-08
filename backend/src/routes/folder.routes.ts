import { Router } from "express";
import { requireAuth } from "@/middlewares/auth";
import { asyncHandler } from "@/utils/asyncHandler";
import * as folderController from "@/controllers/folder.controller";

export const folderRouter = Router();
folderRouter.use(requireAuth);

folderRouter.get("/", asyncHandler(folderController.list));
folderRouter.post("/", asyncHandler(folderController.create));
folderRouter.get("/:folderId/breadcrumb", asyncHandler(folderController.breadcrumb));
folderRouter.get("/:folderId", asyncHandler(folderController.properties));
folderRouter.patch("/:folderId", asyncHandler(folderController.rename));
folderRouter.post("/:folderId/move", asyncHandler(folderController.move));
folderRouter.post("/:folderId/favorite", asyncHandler(folderController.favorite));
folderRouter.delete("/:folderId", asyncHandler(folderController.remove));
folderRouter.post("/:folderId/restore", asyncHandler(folderController.restore));
