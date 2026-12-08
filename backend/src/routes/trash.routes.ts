import { Router } from "express";
import { requireAuth } from "@/middlewares/auth";
import { asyncHandler } from "@/utils/asyncHandler";
import * as trashController from "@/controllers/trash.controller";

export const trashRouter = Router();
trashRouter.use(requireAuth);
trashRouter.get("/", asyncHandler(trashController.list));
