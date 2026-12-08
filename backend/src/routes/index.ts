import { Router } from "express";
import { authRouter } from "@/routes/auth.routes";

export const apiRouter = Router();

apiRouter.use("/auth", authRouter);
