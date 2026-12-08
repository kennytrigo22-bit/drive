import multer from "multer";
import crypto from "crypto";
import path from "path";
import type { Request, Response, NextFunction } from "express";
import { env } from "@/config/env";
import { getSettingNumber, SETTING_KEYS } from "@/services/settings.service";

const tempStorage = multer.diskStorage({
  destination: env.STORAGE_TMP,
  filename: (_req, _file, callback) => {
    callback(null, crypto.randomUUID());
  },
});

/**
 * The maximum upload size is admin-configurable at runtime (see settings.service),
 * so the multer instance — which bakes its limit in at construction time — is
 * rebuilt per request with the current value instead of a single fixed instance.
 */
export function upload(fieldName: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const maxUploadSizeMb = await getSettingNumber(SETTING_KEYS.MAX_UPLOAD_SIZE_MB);
    const instance = multer({
      storage: tempStorage,
      limits: { fileSize: maxUploadSizeMb * 1024 * 1024, files: 50 },
    });
    instance.array(fieldName)(req, res, next);
  };
}

export function originalBaseName(originalname: string): string {
  // multer decodes multipart field values as latin1 by default; re-decode as UTF-8
  // so accented filenames ("Rapport été.pdf") survive intact.
  return path.basename(Buffer.from(originalname, "latin1").toString("utf8"));
}
