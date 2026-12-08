import { Router } from "express";
import { requireAuth } from "@/middlewares/auth";
import { asyncHandler } from "@/utils/asyncHandler";
import * as libraryController from "@/controllers/library.controller";

export const libraryRouter = Router();
libraryRouter.use(requireAuth);
libraryRouter.get("/favorites", asyncHandler(libraryController.listFavorites));
libraryRouter.get("/recent", asyncHandler(libraryController.listRecent));
