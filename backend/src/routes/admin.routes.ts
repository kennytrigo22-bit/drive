import { Router } from "express";
import { requireAuth, requireAdmin } from "@/middlewares/auth";
import { asyncHandler } from "@/utils/asyncHandler";
import * as adminController from "@/controllers/admin.controller";

export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);

adminRouter.get("/users", asyncHandler(adminController.listUsers));
adminRouter.post("/users/invite", asyncHandler(adminController.inviteUser));
adminRouter.patch("/users/:userId/status", asyncHandler(adminController.setUserStatus));
adminRouter.patch("/users/:userId/admin", asyncHandler(adminController.setUserAdmin));
adminRouter.patch("/users/:userId/quota", asyncHandler(adminController.setUserQuota));
adminRouter.get("/users/:userId/sessions", asyncHandler(adminController.listUserSessions));
adminRouter.delete("/users/:userId/sessions/:sessionId", asyncHandler(adminController.revokeUserSession));
adminRouter.get("/users/:userId/activity", asyncHandler(adminController.listUserActivity));

adminRouter.get("/storage", asyncHandler(adminController.storageOverview));
adminRouter.get("/shares", asyncHandler(adminController.activeShares));
adminRouter.delete("/shares/:shareId", asyncHandler(adminController.revokeShare));
adminRouter.get("/share-links", asyncHandler(adminController.activeShareLinks));
adminRouter.delete("/share-links/:linkId", asyncHandler(adminController.revokeShareLink));
adminRouter.get("/protected-folders", asyncHandler(adminController.protectedFolders));

adminRouter.get("/settings", asyncHandler(adminController.getSettings));
adminRouter.put("/settings", asyncHandler(adminController.updateSetting));

adminRouter.get("/audit-log", asyncHandler(adminController.auditLog));
