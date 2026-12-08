import { prisma } from "@/config/prisma";
import type { ActivityAction } from "@prisma/client";

export async function logActivity(params: {
  userId?: string;
  action: ActivityAction;
  folderId?: string;
  fileId?: string;
  targetType?: string;
  targetId?: string;
  ipAddress?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const { userId, action, folderId, fileId, targetType, targetId, ipAddress, userAgent, metadata } = params;
  await prisma.activityLog.create({
    data: {
      userId,
      action,
      folderId,
      fileId,
      targetType,
      targetId,
      ipAddress,
      userAgent,
      metadata: metadata as any,
    },
  });
}
