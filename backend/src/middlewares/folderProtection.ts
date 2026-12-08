import type { Request, Response, NextFunction } from "express";
import { getProtectedAncestorIds } from "@/services/protectedFolder.service";
import { isFolderUnlockTokenValid } from "@/utils/folderUnlock";

/**
 * Blocks access to a folder (or anything inside it) protected by an extra password
 * until the caller presents a valid unlock token for every protected folder in its
 * ancestor chain — obtained from POST /protected-folders/:folderId/unlock. This is
 * always IN ADDITION to the normal permission check, never a replacement for it.
 */
export function requireFolderUnlocked(resolveFolderId: (req: Request) => Promise<string | null>) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const folderId = await resolveFolderId(req);
    if (!folderId) return next();

    const protectedIds = await getProtectedAncestorIds(folderId);
    if (protectedIds.length === 0) return next();

    const header = req.get("x-folder-unlock") ?? "";
    const tokenByFolderId = new Map(
      header
        .split(",")
        .filter(Boolean)
        .map((pair) => pair.split(":"))
        .filter((parts): parts is [string, string] => parts.length === 2)
    );

    for (const protectedId of protectedIds) {
      const token = tokenByFolderId.get(protectedId);
      if (!token || !isFolderUnlockTokenValid(token, req.session!.id, protectedId)) {
        return res.status(423).json({ error: "FOLDER_PASSWORD_REQUIRED", folderId: protectedId });
      }
    }

    next();
  };
}
