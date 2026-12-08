import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  protectedFolderFindUnique,
  protectedFolderUpdate,
  activityLogCreate,
  folderFindUnique,
  folderPermissionFindUnique,
  folderPermissionFindMany,
} = vi.hoisted(() => ({
  protectedFolderFindUnique: vi.fn(),
  protectedFolderUpdate: vi.fn(),
  activityLogCreate: vi.fn(),
  folderFindUnique: vi.fn(),
  folderPermissionFindUnique: vi.fn(),
  folderPermissionFindMany: vi.fn(),
}));

vi.mock("@/config/prisma", () => ({
  prisma: {
    protectedFolder: { findUnique: protectedFolderFindUnique, update: protectedFolderUpdate, upsert: vi.fn(), deleteMany: vi.fn() },
    activityLog: { create: activityLogCreate },
    folder: { findUnique: folderFindUnique },
    folderPermission: { findUnique: folderPermissionFindUnique, findMany: folderPermissionFindMany },
  },
}));

import { verifyFolderPassword, FolderPasswordError } from "@/services/protectedFolder.service";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("verifyFolderPassword", () => {
  it("passes through silently when the folder has no password set at all", async () => {
    protectedFolderFindUnique.mockResolvedValue(null);
    await expect(
      verifyFolderPassword({ folderId: "f1", password: "whatever" })
    ).resolves.toBeUndefined();
  });

  it("rejects the correct-shaped request while already locked out, without even checking the password", async () => {
    protectedFolderFindUnique.mockResolvedValue({
      folderId: "f1",
      passwordHash: "irrelevant",
      failedAttempts: 5,
      lockedUntil: new Date(Date.now() + 60_000),
    });
    const error = await verifyFolderPassword({ folderId: "f1", password: "correct" }).catch((e) => e);
    expect(error).toBeInstanceOf(FolderPasswordError);
    expect((error as InstanceType<typeof FolderPasswordError>).code).toBe("LOCKED");
    expect(protectedFolderUpdate).not.toHaveBeenCalled();
  });

  it("allows an attempt again once the lockout window has elapsed", async () => {
    const argon2 = await import("argon2");
    const realHash = await argon2.hash("secret123", { type: argon2.argon2id });
    protectedFolderFindUnique.mockResolvedValue({
      folderId: "f1",
      passwordHash: realHash,
      failedAttempts: 5,
      lockedUntil: new Date(Date.now() - 1000), // lockout already expired
    });
    await expect(verifyFolderPassword({ folderId: "f1", password: "secret123" })).resolves.toBeUndefined();
  });

  it("increments the failure counter on a wrong password without locking before the threshold", async () => {
    const argon2 = await import("argon2");
    const realHash = await argon2.hash("secret123", { type: argon2.argon2id });
    protectedFolderFindUnique.mockResolvedValue({
      folderId: "f1",
      passwordHash: realHash,
      failedAttempts: 2,
      lockedUntil: null,
    });

    await expect(
      verifyFolderPassword({ folderId: "f1", password: "wrong-guess" })
    ).rejects.toMatchObject({ code: "INVALID" });

    expect(protectedFolderUpdate).toHaveBeenCalledWith({
      where: { folderId: "f1" },
      data: { failedAttempts: 3, lockedUntil: null },
    });
  });

  it("locks the folder out once the 5th failed attempt is reached", async () => {
    const argon2 = await import("argon2");
    const realHash = await argon2.hash("secret123", { type: argon2.argon2id });
    protectedFolderFindUnique.mockResolvedValue({
      folderId: "f1",
      passwordHash: realHash,
      failedAttempts: 4, // this attempt will be the 5th
      lockedUntil: null,
    });

    await expect(
      verifyFolderPassword({ folderId: "f1", password: "wrong-guess" })
    ).rejects.toMatchObject({ code: "INVALID" });

    expect(protectedFolderUpdate).toHaveBeenCalledWith({
      where: { folderId: "f1" },
      data: { failedAttempts: 0, lockedUntil: expect.any(Date) },
    });
  });

  it("resets the failure counter on a successful password", async () => {
    const argon2 = await import("argon2");
    const realHash = await argon2.hash("secret123", { type: argon2.argon2id });
    protectedFolderFindUnique.mockResolvedValue({
      folderId: "f1",
      passwordHash: realHash,
      failedAttempts: 3,
      lockedUntil: null,
    });

    await verifyFolderPassword({ folderId: "f1", password: "secret123" });

    expect(protectedFolderUpdate).toHaveBeenCalledWith({
      where: { folderId: "f1" },
      data: { failedAttempts: 0, lockedUntil: null },
    });
  });
});
