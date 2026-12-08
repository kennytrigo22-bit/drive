import multer from "multer";
import crypto from "crypto";
import path from "path";
import { env } from "@/config/env";

const tempStorage = multer.diskStorage({
  destination: env.STORAGE_TMP,
  filename: (_req, _file, callback) => {
    callback(null, crypto.randomUUID());
  },
});

export const upload = multer({
  storage: tempStorage,
  limits: {
    fileSize: env.MAX_UPLOAD_SIZE_MB * 1024 * 1024,
    files: 50,
  },
});

export function originalBaseName(originalname: string): string {
  // multer decodes multipart field values as latin1 by default; re-decode as UTF-8
  // so accented filenames ("Rapport été.pdf") survive intact.
  return path.basename(Buffer.from(originalname, "latin1").toString("utf8"));
}
