import { Router } from "express";
import { authRateLimiter } from "@/middlewares/security";
import { requireAuth } from "@/middlewares/auth";
import { asyncHandler } from "@/utils/asyncHandler";
import * as authController from "@/controllers/auth.controller";

export const authRouter = Router();

authRouter.get("/csrf", asyncHandler(authController.issueCsrfCookie));
authRouter.post("/request-code", authRateLimiter, asyncHandler(authController.requestCode));
authRouter.post("/verify-code", authRateLimiter, asyncHandler(authController.verifyCode));
authRouter.post("/logout", requireAuth, asyncHandler(authController.logout));
authRouter.get("/me", requireAuth, asyncHandler(authController.me));
authRouter.get("/sessions", requireAuth, asyncHandler(authController.mySessions));
authRouter.post("/sessions/revoke-others", requireAuth, asyncHandler(authController.revokeOtherSessions));
authRouter.delete("/sessions/:sessionId", requireAuth, asyncHandler(authController.revokeSpecificSession));
