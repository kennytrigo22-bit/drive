import { Router } from "express";
import { requireAuth } from "@/middlewares/auth";
import { asyncHandler } from "@/utils/asyncHandler";
import * as shareController from "@/controllers/share.controller";

export const shareRouter = Router();
shareRouter.use(requireAuth);

shareRouter.post("/", asyncHandler(shareController.create));
shareRouter.delete("/:shareId", asyncHandler(shareController.revoke));
shareRouter.get("/shared-by-me", asyncHandler(shareController.sharedByMe));
shareRouter.get("/shared-with-me", asyncHandler(shareController.sharedWithMe));

shareRouter.post("/links", asyncHandler(shareController.createLink));
shareRouter.get("/links", asyncHandler(shareController.listLinks));
shareRouter.delete("/links/:linkId", asyncHandler(shareController.revokeLink));
