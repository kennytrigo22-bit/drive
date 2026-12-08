import { describe, it, expect, vi, afterEach } from "vitest";
import { issueLinkAccessToken, isLinkAccessTokenValid, linkUnlockCookieName } from "@/utils/linkAccessToken";

afterEach(() => {
  vi.useRealTimers();
});

describe("public link access tokens", () => {
  it("validates a freshly issued token for the same link", () => {
    const token = issueLinkAccessToken("link-1");
    expect(isLinkAccessTokenValid(token, "link-1")).toBe(true);
  });

  it("rejects a token issued for a different link", () => {
    const token = issueLinkAccessToken("link-1");
    expect(isLinkAccessTokenValid(token, "link-2")).toBe(false);
  });

  it("rejects an undefined token", () => {
    expect(isLinkAccessTokenValid(undefined, "link-1")).toBe(false);
  });

  it("rejects a tampered signature", () => {
    const token = issueLinkAccessToken("link-1");
    const [expiresAt] = token.split(".");
    expect(isLinkAccessTokenValid(`${expiresAt}.deadbeef`, "link-1")).toBe(false);
  });

  it("rejects an expired token", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    const token = issueLinkAccessToken("link-1");

    vi.setSystemTime(new Date("2026-01-02T01:00:00.000Z")); // past the 24h TTL
    expect(isLinkAccessTokenValid(token, "link-1")).toBe(false);
  });
});

describe("linkUnlockCookieName", () => {
  it("strips hyphens so the cookie name stays a valid token", () => {
    expect(linkUnlockCookieName("abcd-1234-ef56")).toBe("ed_link_abcd1234ef56");
  });

  it("is deterministic for the same link id", () => {
    expect(linkUnlockCookieName("same-id")).toBe(linkUnlockCookieName("same-id"));
  });

  it("differs between two different links", () => {
    expect(linkUnlockCookieName("link-a")).not.toBe(linkUnlockCookieName("link-b"));
  });
});
