import { prisma } from "@/config/prisma";
import { env } from "@/config/env";
import { generateOtpCode, hashSecret, verifySecret } from "@/utils/crypto";
import { logActivity } from "@/services/activityLog.service";
import { getSettingNumber, SETTING_KEYS } from "@/services/settings.service";

export type OtpPurpose = "login" | "external_access";

export class OtpError extends Error {
  constructor(public code: "RATE_LIMITED" | "INVALID" | "EXPIRED" | "LOCKED", message: string) {
    super(message);
  }
}

/**
 * Issues a new OTP for the given email/purpose, invalidating any still-pending code
 * for the same email+purpose so only one code is ever valid at a time.
 */
export async function requestOtp(params: {
  email: string;
  purpose: OtpPurpose;
  userId?: string;
  ipAddress?: string;
}): Promise<{ code: string; expiresAt: Date }> {
  const { email, purpose, userId, ipAddress } = params;

  const recent = await prisma.otpCode.findFirst({
    where: { email, purpose, consumedAt: null },
    orderBy: { createdAt: "desc" },
  });

  if (recent) {
    const cooldownMs = env.OTP_RESEND_COOLDOWN_SECONDS * 1000;
    const elapsedMs = Date.now() - recent.createdAt.getTime();
    if (elapsedMs < cooldownMs) {
      throw new OtpError("RATE_LIMITED", "Veuillez attendre avant de demander un nouveau code.");
    }
    // Invalidate the previous pending code so only the latest one is usable.
    await prisma.otpCode.update({ where: { id: recent.id }, data: { consumedAt: new Date() } });
  }

  const ttlMinutes = await getSettingNumber(SETTING_KEYS.OTP_TTL_MINUTES);
  const code = generateOtpCode(env.OTP_LENGTH);
  const codeHash = await hashSecret(code);
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

  await prisma.otpCode.create({
    data: {
      email,
      purpose,
      userId,
      codeHash,
      expiresAt,
      maxAttempts: env.OTP_MAX_ATTEMPTS,
      ipAddress,
    },
  });

  await logActivity({ userId, action: "OTP_REQUESTED", ipAddress, metadata: { email, purpose } });

  return { code, expiresAt };
}

/**
 * Verifies an OTP code. Always consumes attempts on failure so brute-forcing is bounded,
 * and never reveals whether the email itself has an account.
 */
export async function verifyOtp(params: {
  email: string;
  purpose: OtpPurpose;
  code: string;
  ipAddress?: string;
}): Promise<{ userId?: string }> {
  const { email, purpose, code, ipAddress } = params;

  const otp = await prisma.otpCode.findFirst({
    where: { email, purpose, consumedAt: null },
    orderBy: { createdAt: "desc" },
  });

  if (!otp) {
    throw new OtpError("INVALID", "Code invalide ou expiré.");
  }

  if (otp.expiresAt.getTime() < Date.now()) {
    throw new OtpError("EXPIRED", "Ce code a expiré, demandez-en un nouveau.");
  }

  if (otp.attempts >= otp.maxAttempts) {
    throw new OtpError("LOCKED", "Trop de tentatives. Demandez un nouveau code.");
  }

  const valid = await verifySecret(otp.codeHash, code);

  if (!valid) {
    await prisma.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    await logActivity({
      userId: otp.userId ?? undefined,
      action: "OTP_FAILED",
      ipAddress,
      metadata: { email, purpose },
    });
    throw new OtpError("INVALID", "Code invalide ou expiré.");
  }

  await prisma.otpCode.update({ where: { id: otp.id }, data: { consumedAt: new Date() } });
  await logActivity({
    userId: otp.userId ?? undefined,
    action: "OTP_VERIFIED",
    ipAddress,
    metadata: { email, purpose },
  });

  return { userId: otp.userId ?? undefined };
}
