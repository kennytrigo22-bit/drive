import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { MulterError } from "multer";
import { isProduction } from "@/config/env";

export class AppError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ error: "NOT_FOUND" });
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: "VALIDATION_ERROR", details: err.flatten() });
  }

  if (err instanceof MulterError) {
    const status = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    return res.status(status).json({ error: `UPLOAD_${err.code}`, message: err.message });
  }

  if (err instanceof AppError) {
    return res.status(err.status).json({ error: err.code, message: err.message });
  }

  console.error(err);
  res.status(500).json({
    error: "INTERNAL_ERROR",
    message: isProduction ? "Une erreur est survenue." : (err as Error)?.message,
  });
}
