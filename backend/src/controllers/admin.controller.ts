import type { Request, Response } from "express";
import { z } from "zod";
import * as adminUserService from "@/services/adminUser.service";
import * as adminOverviewService from "@/services/adminOverview.service";
import * as settingsService from "@/services/settings.service";
import { prisma } from "@/config/prisma";
import { ActivityAction, type Prisma } from "@prisma/client";

// --- Users -----------------------------------------------------------------

export async function listUsers(req: Request, res: Response) {
  const query = typeof req.query.query === "string" ? req.query.query : undefined;
  const users = await adminUserService.listUsers({ query });
  res.json({ users: users.map((u) => ({ ...u, storageUsed: u.storageUsed.toString(), storageQuota: u.storageQuota?.toString() ?? null })) });
}

export async function inviteUser(req: Request, res: Response) {
  const body = z.object({ email: z.string().email(), displayName: z.string().optional() }).parse(req.body);
  const user = await adminUserService.inviteUser({ adminId: req.user!.id, ...body });
  res.status(201).json({ user });
}

export async function setUserStatus(req: Request, res: Response) {
  const userId = z.string().uuid().parse(req.params.userId);
  const { status } = z.object({ status: z.enum(["ACTIVE", "DISABLED"]) }).parse(req.body);
  const user = await adminUserService.setUserStatus({ adminId: req.user!.id, userId, status });
  res.json({ user });
}

export async function setUserAdmin(req: Request, res: Response) {
  const userId = z.string().uuid().parse(req.params.userId);
  const { isAdmin } = z.object({ isAdmin: z.boolean() }).parse(req.body);
  const user = await adminUserService.setUserAdmin({ adminId: req.user!.id, userId, isAdmin });
  res.json({ user });
}

export async function setUserQuota(req: Request, res: Response) {
  const userId = z.string().uuid().parse(req.params.userId);
  const { quotaGb } = z.object({ quotaGb: z.number().positive().nullable() }).parse(req.body);
  const quotaBytes = quotaGb === null ? null : BigInt(Math.round(quotaGb * 1024 ** 3));
  const user = await adminUserService.setUserQuota({ adminId: req.user!.id, userId, quotaBytes });
  res.json({ user: { ...user, storageQuota: user.storageQuota?.toString() ?? null, storageUsed: user.storageUsed.toString() } });
}

export async function listUserSessions(req: Request, res: Response) {
  const userId = z.string().uuid().parse(req.params.userId);
  const sessions = await adminUserService.listUserSessions(userId);
  res.json({ sessions });
}

export async function revokeUserSession(req: Request, res: Response) {
  const userId = z.string().uuid().parse(req.params.userId);
  const sessionId = z.string().uuid().parse(req.params.sessionId);
  await adminUserService.revokeUserSession({ adminId: req.user!.id, userId, sessionId });
  res.json({ message: "Session révoquée." });
}

export async function listUserActivity(req: Request, res: Response) {
  const userId = z.string().uuid().parse(req.params.userId);
  const activity = await adminUserService.listUserActivity(userId);
  res.json({ activity });
}

// --- Storage & shares overview ---------------------------------------------

export async function storageOverview(_req: Request, res: Response) {
  res.json(await adminOverviewService.getStorageOverview());
}

export async function activeShares(_req: Request, res: Response) {
  res.json({ shares: await adminOverviewService.listActiveShares() });
}

export async function activeShareLinks(_req: Request, res: Response) {
  const links = await adminOverviewService.listActiveShareLinks();
  res.json({ links: links.map((l) => ({ ...l, accessCount: l.accessCount })) });
}

export async function protectedFolders(_req: Request, res: Response) {
  res.json({ folders: await adminOverviewService.listProtectedFolders() });
}

export async function revokeShare(req: Request, res: Response) {
  const shareId = z.string().uuid().parse(req.params.shareId);
  await adminOverviewService.adminRevokeShare({ adminId: req.user!.id, shareId });
  res.json({ message: "Partage révoqué." });
}

export async function revokeShareLink(req: Request, res: Response) {
  const linkId = z.string().uuid().parse(req.params.linkId);
  await adminOverviewService.adminRevokeShareLink({ adminId: req.user!.id, linkId });
  res.json({ message: "Lien révoqué." });
}

// --- Settings ----------------------------------------------------------------

export async function getSettings(_req: Request, res: Response) {
  res.json({ settings: await settingsService.listSettings() });
}

const KNOWN_SETTING_KEYS = Object.values(settingsService.SETTING_KEYS) as [string, ...string[]];

export async function updateSetting(req: Request, res: Response) {
  const { key, value } = z
    .object({ key: z.enum(KNOWN_SETTING_KEYS), value: z.string() })
    .parse(req.body);
  await settingsService.setSetting({ userId: req.user!.id, key, value });
  res.json({ message: "Paramètre mis à jour." });
}

// --- Audit log ---------------------------------------------------------------

export async function auditLog(req: Request, res: Response) {
  const querySchema = z.object({
    userId: z.string().uuid().optional(),
    action: z.nativeEnum(ActivityAction).optional(),
    page: z.coerce.number().min(1).default(1),
    pageSize: z.coerce.number().min(1).max(200).default(50),
  });
  const { userId, action, page, pageSize } = querySchema.parse(req.query);

  const where: Prisma.ActivityLogWhereInput = { ...(userId ? { userId } : {}), ...(action ? { action } : {}) };
  const [entries, total] = await Promise.all([
    prisma.activityLog.findMany({
      where,
      include: { user: { select: { email: true, displayName: true } } },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.activityLog.count({ where }),
  ]);

  res.json({ entries, total, page, pageSize });
}
