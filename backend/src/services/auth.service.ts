import { prisma } from "@/config/prisma";
import { env } from "@/config/env";
import { requestOtp, verifyOtp, OtpError } from "@/services/otp.service";
import { sendOtpEmail } from "@/services/mail.service";
import type { User } from "@prisma/client";

export class AuthError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

function isInternalEmail(email: string): boolean {
  return email.toLowerCase().endsWith(`@${env.INTERNAL_EMAIL_DOMAIN.toLowerCase()}`);
}

/**
 * A user may request a login code if they are an internal collaborator (domain match,
 * account created or auto-provisioned), OR an external user who already has at least
 * one pending/accepted share invite addressed to their email. This is what prevents
 * an arbitrary external address from ever reaching the OTP step.
 */
async function resolveEligibleUser(email: string): Promise<User | null> {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return existing;

  if (isInternalEmail(email)) {
    // Auto-provision internal collaborators on first login attempt.
    return prisma.user.create({
      data: { email, displayName: email.split("@")[0]!, type: "INTERNAL" },
    });
  }

  const hasInvite = await prisma.shareRecipient.findFirst({ where: { email } });
  if (!hasInvite) return null;

  return prisma.user.create({
    data: { email, displayName: email.split("@")[0]!, type: "EXTERNAL" },
  });
}

export async function startLogin(params: { email: string; ipAddress?: string }): Promise<void> {
  const email = params.email.trim().toLowerCase();
  const user = await resolveEligibleUser(email);

  // Always behave identically whether or not the account exists/qualifies,
  // so the response never reveals account existence.
  if (!user || user.status !== "ACTIVE") return;

  const { code } = await requestOtp({ email, purpose: "login", userId: user.id, ipAddress: params.ipAddress });
  await sendOtpEmail(email, code, env.OTP_TTL_MINUTES);
}

export async function completeLogin(params: {
  email: string;
  code: string;
  ipAddress?: string;
}): Promise<User> {
  const email = params.email.trim().toLowerCase();

  try {
    const { userId } = await verifyOtp({ email, purpose: "login", code: params.code, ipAddress: params.ipAddress });
    if (!userId) throw new AuthError("INVALID_CODE", "Code invalide ou expiré.");

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.status !== "ACTIVE") throw new AuthError("ACCOUNT_DISABLED", "Ce compte est désactivé.");

    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return user;
  } catch (error) {
    if (error instanceof OtpError) {
      throw new AuthError(error.code, error.message);
    }
    throw error;
  }
}
