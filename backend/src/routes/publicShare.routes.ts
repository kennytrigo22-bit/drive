import { Router } from "express";
import rateLimit from "express-rate-limit";
import { env } from "@/config/env";
import { asyncHandler } from "@/utils/asyncHandler";
import * as publicShareController from "@/controllers/publicShare.controller";

export const publicShareRouter = Router();

// No authentication: this is the "anyone with the link" surface. Still rate-limited,
// since the password-unlock endpoint is otherwise guessable by brute force.
const linkRateLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MINUTES * 60 * 1000,
  max: env.AUTH_RATE_LIMIT_MAX_REQUESTS,
});

publicShareRouter.get("/:token", asyncHandler(publicShareController.view));
publicShareRouter.post("/:token/unlock", linkRateLimiter, asyncHandler(publicShareController.unlock));
publicShareRouter.get("/:token/files/:fileId/download", asyncHandler(publicShareController.downloadLinkedFile));
publicShareRouter.get("/:token/download", asyncHandler(publicShareController.downloadLinkedFile));
