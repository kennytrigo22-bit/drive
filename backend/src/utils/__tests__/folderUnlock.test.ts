import { describe, it, expect, vi, afterEach } from "vitest";
import { issueFolderUnlockToken, isFolderUnlockTokenValid } from "@/utils/folderUnlock";

afterEach(() => {
  vi.useRealTimers();
});

describe("folder unlock tokens", () => {
  it("validates a freshly issued token for the same session and folder", () => {
    const token = issueFolderUnlockToken("session-1", "folder-1");
    expect(isFolderUnlockTokenValid(token, "session-1", "folder-1")).toBe(true);
  });

  it("rejects a token issued for a different session", () => {
    const token = issueFolderUnlockToken("session-1", "folder-1");
    expect(isFolderUnlockTokenValid(token, "session-2", "folder-1")).toBe(false);
  });

  it("rejects a token issued for a different folder", () => {
    const token = issueFolderUnlockToken("session-1", "folder-1");
    expect(isFolderUnlockTokenValid(token, "session-1", "folder-2")).toBe(false);
  });

  it("rejects a tampered signature", () => {
    const token = issueFolderUnlockToken("session-1", "folder-1");
    const [expiresAt] = token.split(".");
    const tampered = `${expiresAt}.${"0".repeat(64)}`;
    expect(isFolderUnlockTokenValid(tampered, "session-1", "folder-1")).toBe(false);
  });

  it("rejects a malformed token", () => {
    expect(isFolderUnlockTokenValid("not-a-token", "session-1", "folder-1")).toBe(false);
    expect(isFolderUnlockTokenValid("", "session-1", "folder-1")).toBe(false);
  });

  it("rejects an expired token even with a valid signature", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    const token = issueFolderUnlockToken("session-1", "folder-1");

    vi.setSystemTime(new Date("2026-01-01T03:00:00.000Z")); // past the 2h TTL
    expect(isFolderUnlockTokenValid(token, "session-1", "folder-1")).toBe(false);
  });

  it("a token for one folder cannot unlock a sibling folder it was never issued for", () => {
    const tokenForA = issueFolderUnlockToken("session-1", "folder-a");
    expect(isFolderUnlockTokenValid(tokenForA, "session-1", "folder-b")).toBe(false);
  });
});
