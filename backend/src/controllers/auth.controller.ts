import type { Request, Response } from "express";
import { z } from "zod";
import { env, isProduction } from "@/config/env";
import { startLogin, completeLogin, AuthError } from "@/services/auth.service";
import { createSession, revokeSession, revokeAllOtherSessions, listActiveSessions, SESSION_COOKIE_NAME, CSRF_COOKIE_NAME } from "@/services/session.service";
import { logActivity } from "@/services/activityLog.service";
import { generateToken } from "@/utils/crypto";

const requestCodeSchema = z.object({ email: z.string().email() });
const verifyCodeSchema = z.object({ email: z.string().email(), code: z.string().min(4).max(10) });

function cookieOptions(maxAgeMs: number) {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax" as const,
    maxAge: maxAgeMs,
    path: "/",
  };
}

export async function requestCode(req: Request, res: Response) {
  const { email } = requestCodeSchema.parse(req.body);
  await startLogin({ email, ipAddress: req.ip });
  // Generic response regardless of outcome — never confirms whether the account exists.
  res.json({ message: "Si cette adresse est autorisée, un code vient de lui être envoyé." });
}

export async function verifyCode(req: Request, res: Response) {
  const { email, code } = verifyCodeSchema.parse(req.body);

  try {
    const user = await completeLogin({ email, code, ipAddress: req.ip });
    const { rawToken, csrfToken } = await createSession({
      userId: user.id,
      userAgent: req.get("user-agent"),
      ipAddress: req.ip,
    });

    const maxAgeMs = env.SESSION_MAX_DURATION_HOURS * 60 * 60 * 1000;
    res.cookie(SESSION_COOKIE_NAME, rawToken, cookieOptions(maxAgeMs));
    // CSRF cookie is intentionally NOT httpOnly: the frontend reads it to echo it back as a header.
    res.cookie(CSRF_COOKIE_NAME, csrfToken, { ...cookieOptions(maxAgeMs), httpOnly: false });

    await logActivity({ userId: user.id, action: "LOGIN_SUCCESS", ipAddress: req.ip });

    res.json({
      user: { id: user.id, email: user.email, displayName: user.displayName, type: user.type, isAdmin: user.isAdmin },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      await logActivity({ action: "LOGIN_FAILURE", ipAddress: req.ip, metadata: { email, reason: error.code } });
      return res.status(401).json({ error: error.code, message: error.message });
    }
    throw error;
  }
}

export async function logout(req: Request, res: Response) {
  if (req.session) {
    await revokeSession(req.session.id);
    await logActivity({ userId: req.user?.id, action: "LOGOUT", ipAddress: req.ip });
  }
  res.clearCookie(SESSION_COOKIE_NAME, { path: "/" });
  res.clearCookie(CSRF_COOKIE_NAME, { path: "/" });
  res.json({ message: "Déconnecté." });
}

export async function me(req: Request, res: Response) {
  const user = req.user!;
  res.json({ user: { id: user.id, email: user.email, displayName: user.displayName, type: user.type, isAdmin: user.isAdmin } });
}

export async function mySessions(req: Request, res: Response) {
  const sessions = await listActiveSessions(req.user!.id);
  res.json({
    sessions: sessions.map((s) => ({
      id: s.id,
      current: s.id === req.session!.id,
      userAgent: s.userAgent,
      ipAddress: s.ipAddress,
      createdAt: s.createdAt,
      lastSeenAt: s.lastSeenAt,
      expiresAt: s.expiresAt,
    })),
  });
}

export async function revokeOtherSessions(req: Request, res: Response) {
  await revokeAllOtherSessions(req.user!.id, req.session!.id);
  res.json({ message: "Les autres sessions ont été déconnectées." });
}

export async function revokeSpecificSession(req: Request, res: Response) {
  const sessionId = z.string().uuid().parse(req.params.sessionId);
  // Scope the revoke to the current user's own sessions — never let a user revoke
  // another user's session by guessing its id (IDOR).
  const sessions = await listActiveSessions(req.user!.id);
  const target = sessions.find((s) => s.id === sessionId);
  if (!target) return res.status(404).json({ error: "NOT_FOUND" });
  await revokeSession(sessionId);
  await logActivity({ userId: req.user!.id, action: "SESSION_REVOKED", ipAddress: req.ip, targetId: sessionId });
  res.json({ message: "Session révoquée." });
}

/** Issues a CSRF cookie for anonymous visitors before their first POST (e.g. the login form). */
export async function issueCsrfCookie(req: Request, res: Response) {
  if (req.cookies?.[CSRF_COOKIE_NAME]) return res.json({ ok: true });
  const token = generateToken(32);
  res.cookie(CSRF_COOKIE_NAME, token, { httpOnly: false, secure: isProduction, sameSite: "lax", path: "/" });
  res.json({ ok: true });
}
