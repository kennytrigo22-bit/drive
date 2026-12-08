import type { Request, Response } from "express";
import { prisma } from "@/config/prisma";

/** Lists everything the user owns that currently sits in the trash (folders + files). */
export async function list(req: Request, res: Response) {
  const userId = req.user!.id;
  const [folders, files] = await Promise.all([
    prisma.folder.findMany({ where: { ownerId: userId, trashedAt: { not: null } }, orderBy: { trashedAt: "desc" } }),
    prisma.file.findMany({ where: { ownerId: userId, trashedAt: { not: null } }, orderBy: { trashedAt: "desc" } }),
  ]);
  res.json({
    folders,
    files: files.map((f) => ({ ...f, sizeBytes: f.sizeBytes.toString() })),
  });
}
