import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  getEffectiveFolderAccess,
  getEffectiveFileAccess,
  requireFolderAccess,
  requireFileAccess,
  levelAtLeast,
  AccessDeniedError,
} from "@/services/permission.service";

const { folderFindUnique, folderPermissionFindUnique, folderPermissionFindMany, fileFindUnique, filePermissionFindUnique } =
  vi.hoisted(() => ({
    folderFindUnique: vi.fn(),
    folderPermissionFindUnique: vi.fn(),
    folderPermissionFindMany: vi.fn(),
    fileFindUnique: vi.fn(),
    filePermissionFindUnique: vi.fn(),
  }));

vi.mock("@/config/prisma", () => ({
  prisma: {
    folder: { findUnique: folderFindUnique },
    folderPermission: { findUnique: folderPermissionFindUnique, findMany: folderPermissionFindMany },
    file: { findUnique: fileFindUnique },
    filePermission: { findUnique: filePermissionFindUnique },
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("levelAtLeast", () => {
  it("ranks MANAGER > EDITOR > VIEWER", () => {
    expect(levelAtLeast("MANAGER", "VIEWER")).toBe(true);
    expect(levelAtLeast("MANAGER", "EDITOR")).toBe(true);
    expect(levelAtLeast("MANAGER", "MANAGER")).toBe(true);
    expect(levelAtLeast("EDITOR", "MANAGER")).toBe(false);
    expect(levelAtLeast("VIEWER", "EDITOR")).toBe(false);
  });

  it("treats no access (null) as failing any requirement", () => {
    expect(levelAtLeast(null, "VIEWER")).toBe(false);
  });
});

describe("getEffectiveFolderAccess", () => {
  it("returns null when the folder does not exist", async () => {
    folderFindUnique.mockResolvedValue(null);
    expect(await getEffectiveFolderAccess("u1", "missing")).toBeNull();
  });

  it("grants MANAGER to the owner, without even checking explicit permissions", async () => {
    folderFindUnique.mockResolvedValue({ id: "f1", ownerId: "owner-1", path: "/" });
    const level = await getEffectiveFolderAccess("owner-1", "f1");
    expect(level).toBe("MANAGER");
    expect(folderPermissionFindUnique).not.toHaveBeenCalled();
  });

  it("returns null for a stranger with no grant anywhere in the ancestor chain", async () => {
    folderFindUnique.mockResolvedValue({ id: "f1", ownerId: "owner-1", path: "/" });
    folderPermissionFindUnique.mockResolvedValue(null);
    expect(await getEffectiveFolderAccess("stranger", "f1")).toBeNull();
    // No ancestors to walk (root-level folder) — never even queries findMany.
    expect(folderPermissionFindMany).not.toHaveBeenCalled();
  });

  it("prefers a direct grant on the folder itself over any inherited ancestor grant", async () => {
    folderFindUnique.mockResolvedValue({ id: "child", ownerId: "owner-1", path: "/parent/" });
    folderPermissionFindUnique.mockResolvedValue({ accessLevel: "EDITOR" });
    const level = await getEffectiveFolderAccess("u2", "child");
    expect(level).toBe("EDITOR");
    expect(folderPermissionFindMany).not.toHaveBeenCalled();
  });

  it("walks the ancestor chain nearest-first when there is no direct grant", async () => {
    folderFindUnique.mockResolvedValue({ id: "child", ownerId: "owner-1", path: "/grandparent/parent/" });
    folderPermissionFindUnique.mockResolvedValue(null);
    folderPermissionFindMany.mockResolvedValue([
      { folderId: "grandparent", accessLevel: "VIEWER" },
      { folderId: "parent", accessLevel: "EDITOR" },
    ]);
    const level = await getEffectiveFolderAccess("u2", "child");
    // "parent" is nearer than "grandparent" in the reversed path, so it wins.
    expect(level).toBe("EDITOR");
  });

  it("falls through to a farther ancestor only when the nearer one has no grant", async () => {
    folderFindUnique.mockResolvedValue({ id: "child", ownerId: "owner-1", path: "/grandparent/parent/" });
    folderPermissionFindUnique.mockResolvedValue(null);
    folderPermissionFindMany.mockResolvedValue([{ folderId: "grandparent", accessLevel: "VIEWER" }]);
    const level = await getEffectiveFolderAccess("u2", "child");
    expect(level).toBe("VIEWER");
  });

  it("never lets a non-inherited ancestor grant leak down to a child folder", async () => {
    // The service only ever queries ancestor grants with `inherited: true` — simulate
    // the DB correctly excluding a non-inherited grant from the result set.
    folderFindUnique.mockResolvedValue({ id: "child", ownerId: "owner-1", path: "/parent/" });
    folderPermissionFindUnique.mockResolvedValue(null);
    folderPermissionFindMany.mockResolvedValue([]);
    expect(await getEffectiveFolderAccess("u2", "child")).toBeNull();
    expect(folderPermissionFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ inherited: true }) })
    );
  });
});

describe("getEffectiveFileAccess", () => {
  it("grants MANAGER to the file's owner", async () => {
    fileFindUnique.mockResolvedValue({ id: "file-1", ownerId: "owner-1", folderId: null });
    expect(await getEffectiveFileAccess("owner-1", "file-1")).toBe("MANAGER");
  });

  it("uses a direct file-level grant when present, without consulting the parent folder", async () => {
    fileFindUnique.mockResolvedValue({ id: "file-1", ownerId: "owner-1", folderId: "folder-1" });
    filePermissionFindUnique.mockResolvedValue({ accessLevel: "VIEWER" });
    expect(await getEffectiveFileAccess("u2", "file-1")).toBe("VIEWER");
    expect(folderFindUnique).not.toHaveBeenCalled();
  });

  it("falls back to the parent folder's effective access when the file has no grant of its own", async () => {
    fileFindUnique.mockResolvedValue({ id: "file-1", ownerId: "owner-1", folderId: "folder-1" });
    filePermissionFindUnique.mockResolvedValue(null);
    folderFindUnique.mockResolvedValue({ id: "folder-1", ownerId: "owner-1", path: "/" });
    folderPermissionFindUnique.mockResolvedValue({ accessLevel: "EDITOR" });
    expect(await getEffectiveFileAccess("u2", "file-1")).toBe("EDITOR");
  });

  it("returns null for a file with no folder and no grant", async () => {
    fileFindUnique.mockResolvedValue({ id: "file-1", ownerId: "owner-1", folderId: null });
    filePermissionFindUnique.mockResolvedValue(null);
    expect(await getEffectiveFileAccess("u2", "file-1")).toBeNull();
  });
});

describe("requireFolderAccess / requireFileAccess", () => {
  it("throws AccessDeniedError when the level is insufficient", async () => {
    folderFindUnique.mockResolvedValue({ id: "f1", ownerId: "owner-1", path: "/" });
    folderPermissionFindUnique.mockResolvedValue({ accessLevel: "VIEWER" });
    await expect(requireFolderAccess("u2", "f1", "EDITOR")).rejects.toBeInstanceOf(AccessDeniedError);
  });

  it("resolves silently when the level is sufficient", async () => {
    folderFindUnique.mockResolvedValue({ id: "f1", ownerId: "owner-1", path: "/" });
    folderPermissionFindUnique.mockResolvedValue({ accessLevel: "MANAGER" });
    await expect(requireFolderAccess("u2", "f1", "EDITOR")).resolves.toBeUndefined();
  });

  it("throws for a file when there is no access at all", async () => {
    fileFindUnique.mockResolvedValue({ id: "file-1", ownerId: "owner-1", folderId: null });
    filePermissionFindUnique.mockResolvedValue(null);
    await expect(requireFileAccess("stranger", "file-1", "VIEWER")).rejects.toBeInstanceOf(AccessDeniedError);
  });
});
