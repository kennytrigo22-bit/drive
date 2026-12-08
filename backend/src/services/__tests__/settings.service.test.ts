import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { systemSettingFindMany, systemSettingUpsert, activityLogCreate } = vi.hoisted(() => ({
  systemSettingFindMany: vi.fn(),
  systemSettingUpsert: vi.fn(),
  activityLogCreate: vi.fn(),
}));

vi.mock("@/config/prisma", () => ({
  prisma: {
    systemSetting: { findMany: systemSettingFindMany, upsert: systemSettingUpsert },
    activityLog: { create: activityLogCreate },
  },
}));

import { getSetting, getSettingNumber, setSetting, isInternalEmail, SETTING_KEYS } from "@/services/settings.service";

// Each test starts 10 minutes after the previous one — comfortably past the
// service's 30s cache TTL even after a test advances time on its own — so one
// test's cached reads can never leak into the next (the in-memory cache lives
// at module scope and is not reset between tests).
let tick = 0;
beforeEach(() => {
  vi.clearAllMocks();
  systemSettingFindMany.mockResolvedValue([]);
  vi.useFakeTimers();
  tick += 1;
  vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z").getTime() + tick * 600_000);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("getSetting", () => {
  it("falls back to the .env default when nothing is stored in the database", async () => {
    const value = await getSetting(SETTING_KEYS.OTP_TTL_MINUTES);
    expect(value).toBe("5"); // OTP_TTL_MINUTES default in the test env schema
  });

  it("returns the stored value once the admin has overridden it", async () => {
    systemSettingFindMany.mockResolvedValue([{ key: SETTING_KEYS.OTP_TTL_MINUTES, value: "15" }]);
    expect(await getSetting(SETTING_KEYS.OTP_TTL_MINUTES)).toBe("15");
  });

  it("caches DB reads for 30 seconds instead of hitting the database every time", async () => {
    await getSetting(SETTING_KEYS.OTP_TTL_MINUTES);
    await getSetting(SETTING_KEYS.OTP_TTL_MINUTES);
    expect(systemSettingFindMany).toHaveBeenCalledTimes(1);
  });

  it("refreshes from the database once the cache ages past its TTL", async () => {
    await getSetting(SETTING_KEYS.OTP_TTL_MINUTES);
    vi.advanceTimersByTime(31_000); // just past the 30s TTL
    await getSetting(SETTING_KEYS.OTP_TTL_MINUTES);
    expect(systemSettingFindMany).toHaveBeenCalledTimes(2);
  });
});

describe("getSettingNumber", () => {
  it("coerces the stored string to a number", async () => {
    systemSettingFindMany.mockResolvedValue([{ key: SETTING_KEYS.SESSION_MAX_DURATION_HOURS, value: "48" }]);
    expect(await getSettingNumber(SETTING_KEYS.SESSION_MAX_DURATION_HOURS)).toBe(48);
  });
});

describe("setSetting", () => {
  it("persists the new value and invalidates the cache so the next read is fresh", async () => {
    await getSetting(SETTING_KEYS.MAX_UPLOAD_SIZE_MB); // warms the cache
    await setSetting({ userId: "admin-1", key: SETTING_KEYS.MAX_UPLOAD_SIZE_MB, value: "1024" });

    systemSettingFindMany.mockResolvedValue([{ key: SETTING_KEYS.MAX_UPLOAD_SIZE_MB, value: "1024" }]);
    expect(await getSetting(SETTING_KEYS.MAX_UPLOAD_SIZE_MB)).toBe("1024");
    // The cache was warmed once, invalidated by setSetting, then reloaded — two DB reads total.
    expect(systemSettingFindMany).toHaveBeenCalledTimes(2);
  });

  it("logs who changed the setting and to what", async () => {
    await setSetting({ userId: "admin-1", key: SETTING_KEYS.OTP_TTL_MINUTES, value: "10" });
    expect(activityLogCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ userId: "admin-1", action: "SETTINGS_CHANGED" }),
      })
    );
  });
});

describe("isInternalEmail", () => {
  it("accepts an address on the configured internal domain", async () => {
    expect(await isInternalEmail("jean.dupont@equilibregroupe.com")).toBe(true);
  });

  it("is case-insensitive", async () => {
    expect(await isInternalEmail("Jean.Dupont@EquilibreGroupe.com")).toBe(true);
  });

  it("rejects an external address", async () => {
    expect(await isInternalEmail("jean.dupont@gmail.com")).toBe(false);
  });

  it("rejects a look-alike domain that merely ends with the internal one as a substring", async () => {
    // "notequilibregroupe.com" ends with "equilibregroupe.com" as a raw substring,
    // but is not the same domain — the leading "@" in the suffix check must catch this.
    expect(await isInternalEmail("attacker@notequilibregroupe.com")).toBe(false);
  });

  it("rejects a subdomain impersonation attempt", async () => {
    expect(await isInternalEmail("attacker@equilibregroupe.com.evil.example")).toBe(false);
  });
});
