import { Router, type Request } from "express";
import { requireAuth } from "@/middlewares/auth";
import { requireFolderUnlocked } from "@/middlewares/folderProtection";
import { asyncHandler } from "@/utils/asyncHandler";
import * as folderController from "@/controllers/folder.controller";
import * as protectedFolderController from "@/controllers/protectedFolder.controller";

export const folderRouter = Router();
folderRouter.use(requireAuth);

const parentIdFromQuery = async (req: Request) => (req.query.parentId ? String(req.query.parentId) : null);
const folderIdFromParams = async (req: Request) => req.params.folderId ?? null;

folderRouter.get("/", requireFolderUnlocked(parentIdFromQuery), asyncHandler(folderController.list));
folderRouter.post("/", asyncHandler(folderController.create));
folderRouter.get("/:folderId/breadcrumb", asyncHandler(folderController.breadcrumb));
folderRouter.get("/:folderId", requireFolderUnlocked(folderIdFromParams), asyncHandler(folderController.properties));
folderRouter.patch("/:folderId", asyncHandler(folderController.rename));
folderRouter.post("/:folderId/move", asyncHandler(folderController.move));
folderRouter.post("/:folderId/favorite", asyncHandler(folderController.favorite));
folderRouter.delete("/:folderId", asyncHandler(folderController.remove));
folderRouter.post("/:folderId/restore", asyncHandler(folderController.restore));
folderRouter.delete("/:folderId/purge", asyncHandler(folderController.purge));

folderRouter.post("/:folderId/password", asyncHandler(protectedFolderController.setPassword));
folderRouter.delete("/:folderId/password", asyncHandler(protectedFolderController.removePassword));
folderRouter.post("/:folderId/unlock", asyncHandler(protectedFolderController.unlock));
