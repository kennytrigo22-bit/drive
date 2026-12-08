import type { Request, Response } from "express";
import { z } from "zod";
import * as sharingService from "@/services/sharing.service";
import * as shareLinkService from "@/services/shareLink.service";
import { env } from "@/config/env";

const accessLevelSchema = z.enum(["VIEWER", "EDITOR", "MANAGER"]);

const createShareSchema = z.object({
  folderId: z.string().uuid().optional(),
  fileId: z.string().uuid().optional(),
  accessLevel: accessLevelSchema,
  recipientEmails: z.array(z.string().email()).min(1).max(50),
  message: z.string().max(2000).optional(),
});

export async function create(req: Request, res: Response) {
  const body = createShareSchema.parse(req.body);
  const share = await sharingService.createShare({ createdById: req.user!.id, ...body });
  res.status(201).json({ share });
}

export async function revoke(req: Request, res: Response) {
  const shareId = z.string().uuid().parse(req.params.shareId);
  await sharingService.revokeShare({ userId: req.user!.id, shareId });
  res.json({ message: "Partage révoqué." });
}

export async function sharedByMe(req: Request, res: Response) {
  const shares = await sharingService.listSharedByMe(req.user!.id);
  res.json({ shares });
}

export async function sharedWithMe(req: Request, res: Response) {
  const result = await sharingService.listSharedWithMe(req.user!.id);
  res.json(result);
}

const createLinkSchema = z.object({
  folderId: z.string().uuid().optional(),
  fileId: z.string().uuid().optional(),
  accessLevel: accessLevelSchema,
  allowDownload: z.boolean().default(true),
  expiresAt: z.string().datetime().optional(),
  password: z.string().min(4).max(128).optional(),
});

export async function createLink(req: Request, res: Response) {
  const body = createLinkSchema.parse(req.body);
  const { link, rawToken } = await shareLinkService.createShareLink({
    createdById: req.user!.id,
    folderId: body.folderId,
    fileId: body.fileId,
    accessLevel: body.accessLevel,
    allowDownload: body.allowDownload,
    expiresAt: body.expiresAt ? new Date(body.expiresAt) : undefined,
    password: body.password,
  });
  res.status(201).json({
    link: { id: link.id, accessLevel: link.accessLevel, allowDownload: link.allowDownload, expiresAt: link.expiresAt, hasPassword: Boolean(link.passwordHash) },
    url: `${env.APP_BASE_URL}/s/${rawToken}`,
  });
}

export async function revokeLink(req: Request, res: Response) {
  const linkId = z.string().uuid().parse(req.params.linkId);
  await shareLinkService.revokeShareLink({ userId: req.user!.id, linkId });
  res.json({ message: "Lien révoqué." });
}

export async function listLinks(req: Request, res: Response) {
  const folderId = req.query.folderId ? z.string().uuid().parse(req.query.folderId) : undefined;
  const fileId = req.query.fileId ? z.string().uuid().parse(req.query.fileId) : undefined;
  const links = await shareLinkService.listShareLinksFor({ userId: req.user!.id, folderId, fileId });
  res.json({
    links: links.map((l) => ({
      id: l.id, accessLevel: l.accessLevel, allowDownload: l.allowDownload,
      expiresAt: l.expiresAt, hasPassword: Boolean(l.passwordHash),
      accessCount: l.accessCount, lastAccessedAt: l.lastAccessedAt, createdAt: l.createdAt,
    })),
  });
}
