import type { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "@/config/prisma";
import { storage } from "@/services/storage.service";
import * as shareLinkService from "@/services/shareLink.service";
import { linkUnlockCookieName, issueLinkAccessToken, isLinkAccessTokenValid } from "@/utils/linkAccessToken";
import { AppError } from "@/middlewares/errorHandler";
import { isProduction } from "@/config/env";

async function resolveLinkOr404(token: string) {
  try {
    return await shareLinkService.resolveShareLink(token);
  } catch {
    throw new AppError(404, "NOT_FOUND", "Ce lien n'existe pas ou a expiré.");
  }
}

function hasValidUnlockCookie(req: Request, linkId: string): boolean {
  const cookie = req.cookies?.[linkUnlockCookieName(linkId)];
  return isLinkAccessTokenValid(cookie, linkId);
}

/** Public metadata/listing for a share link — the entry point of `/s/:token`. */
export async function view(req: Request, res: Response) {
  const link = await resolveLinkOr404(req.params.token!);
  const requiresPassword = Boolean(link.passwordHash) && !hasValidUnlockCookie(req, link.id);

  const item = link.folderId
    ? await prisma.folder.findUnique({ where: { id: link.folderId } })
    : await prisma.file.findUnique({ where: { id: link.fileId! } });

  if (!item || item.trashedAt) {
    throw new AppError(404, "NOT_FOUND", "Cet élément n'existe plus.");
  }

  if (requiresPassword) {
    return res.json({ requiresPassword: true, itemType: link.folderId ? "folder" : "file", itemName: item.name });
  }

  await shareLinkService.touchShareLinkAccess(link.id);

  if (link.folderId) {
    const [folders, files] = await Promise.all([
      prisma.folder.findMany({ where: { parentId: link.folderId, trashedAt: null }, orderBy: { name: "asc" } }),
      prisma.file.findMany({ where: { folderId: link.folderId, trashedAt: null }, orderBy: { name: "asc" } }),
    ]);
    return res.json({
      requiresPassword: false,
      itemType: "folder",
      folder: { id: item.id, name: item.name },
      allowDownload: link.allowDownload,
      folders,
      files: files.map((f) => ({ ...f, sizeBytes: f.sizeBytes.toString() })),
    });
  }

  const file = item as { id: string; name: string; mimeType: string; sizeBytes: bigint };
  res.json({
    requiresPassword: false,
    itemType: "file",
    allowDownload: link.allowDownload,
    file: { id: file.id, name: file.name, mimeType: file.mimeType, sizeBytes: file.sizeBytes.toString() },
  });
}

const unlockSchema = z.object({ password: z.string().min(1) });

export async function unlock(req: Request, res: Response) {
  const link = await resolveLinkOr404(req.params.token!);
  const { password } = unlockSchema.parse(req.body);

  try {
    await shareLinkService.verifyShareLinkPassword(link.id, password);
  } catch (error) {
    if (error instanceof shareLinkService.ShareLinkError) {
      throw new AppError(401, error.code, error.message);
    }
    throw error;
  }

  res.cookie(linkUnlockCookieName(link.id), issueLinkAccessToken(link.id), {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    maxAge: 24 * 60 * 60 * 1000,
    path: "/api/s",
  });
  res.json({ ok: true });
}

/** Streams a file reached only through a public link — never the direct storage path. */
export async function downloadLinkedFile(req: Request, res: Response) {
  const link = await resolveLinkOr404(req.params.token!);
  if (link.passwordHash && !hasValidUnlockCookie(req, link.id)) {
    throw new AppError(401, "PASSWORD_REQUIRED", "Mot de passe requis.");
  }
  if (!link.allowDownload) {
    throw new AppError(403, "DOWNLOAD_DISABLED", "Le téléchargement n'est pas autorisé pour ce lien.");
  }

  const fileId = link.fileId ?? z.string().uuid().parse(req.params.fileId);
  if (link.folderId) {
    // When the link targets a folder, only files directly inside that folder are servable
    // through it — never an arbitrary file id elsewhere in the system.
    const file = await prisma.file.findFirst({ where: { id: fileId, folderId: link.folderId, trashedAt: null } });
    if (!file) throw new AppError(404, "NOT_FOUND", "Fichier introuvable dans ce partage.");
  }

  const file = await prisma.file.findUniqueOrThrow({ where: { id: fileId } });
  await shareLinkService.touchShareLinkAccess(link.id);

  res.setHeader("Content-Type", file.mimeType);
  res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`);
  res.setHeader("Content-Length", Number(file.sizeBytes));
  storage.createReadStream(file.storageKey).pipe(res);
}
