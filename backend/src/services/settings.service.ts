import { prisma } from "@/config/prisma";
import { env } from "@/config/env";
import { logActivity } from "@/services/activityLog.service";

/**
 * Runtime-configurable settings, backed by the `SystemSetting` table so an
 * administrator can change them from the admin panel without a redeploy. Each
 * falls back to its `.env` default the first time it's read. A short in-memory
 * cache avoids a DB round trip on every request on a mutualized host where
 * connections are a scarcer resource than a few seconds of staleness.
 */
const CACHE_TTL_MS = 30_000;
let cache: Record<string, string> | null = null;
let cacheLoadedAt = 0;

export const SETTING_KEYS = {
  OTP_TTL_MINUTES: "otp_ttl_minutes",
  SESSION_MAX_DURATION_HOURS: "session_max_duration_hours",
  MAX_UPLOAD_SIZE_MB: "max_upload_size_mb",
  INTERNAL_EMAIL_DOMAIN: "internal_email_domain",
} as const;

const DEFAULTS: Record<string, string> = {
  [SETTING_KEYS.OTP_TTL_MINUTES]: String(env.OTP_TTL_MINUTES),
  [SETTING_KEYS.SESSION_MAX_DURATION_HOURS]: String(env.SESSION_MAX_DURATION_HOURS),
  [SETTING_KEYS.MAX_UPLOAD_SIZE_MB]: String(env.MAX_UPLOAD_SIZE_MB),
  [SETTING_KEYS.INTERNAL_EMAIL_DOMAIN]: env.INTERNAL_EMAIL_DOMAIN,
};

async function loadCache(): Promise<Record<string, string>> {
  if (cache && Date.now() - cacheLoadedAt < CACHE_TTL_MS) return cache;
  const rows = await prisma.systemSetting.findMany();
  const fresh: Record<string, string> = { ...DEFAULTS };
  for (const row of rows) fresh[row.key] = row.value;
  cache = fresh;
  cacheLoadedAt = Date.now();
  return fresh;
}

export async function getSetting(key: string): Promise<string> {
  const values = await loadCache();
  return values[key] ?? DEFAULTS[key] ?? "";
}

export async function getSettingNumber(key: string): Promise<number> {
  return Number(await getSetting(key));
}

export async function setSetting(params: { userId: string; key: string; value: string; description?: string }): Promise<void> {
  await prisma.systemSetting.upsert({
    where: { key: params.key },
    update: { value: params.value, description: params.description },
    create: { key: params.key, value: params.value, description: params.description },
  });
  cache = null; // invalidate — next read repopulates from DB
  await logActivity({ userId: params.userId, action: "SETTINGS_CHANGED", metadata: { key: params.key, value: params.value } });
}

export async function listSettings(): Promise<Record<string, string>> {
  return loadCache();
}

export async function isInternalEmail(email: string): Promise<boolean> {
  const domain = await getSetting(SETTING_KEYS.INTERNAL_EMAIL_DOMAIN);
  return email.toLowerCase().endsWith(`@${domain.toLowerCase()}`);
}
