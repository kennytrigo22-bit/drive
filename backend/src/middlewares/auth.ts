import type { Request, Response, NextFunction } from "express";
import { prisma } from "@/config/prisma";
import { getActiveSession, verifyCsrfToken, SESSION_COOKIE_NAME, CSRF_COOKIE_NAME } from "@/services/session.service";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Resolves the current session + user from the session cookie, if any.
 * Does not reject the request — downstream `requireAuth` does that — so this
 * can also run on public/external routes that behave differently when logged in.
 */
export async function attachSession(req: Request, _res: Response, next: NextFunction) {
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (!rawToken) return next();

  const session = await getActiveSession(rawToken);
  if (!session) return next();

  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user || user.status !== "ACTIVE") return next();

  req.session = session;
  req.user = user;

  // CSRF: double-submit cookie pattern. Required on any state-changing request
  // once a session exists; GET/HEAD/OPTIONS are exempt as they must stay side-effect-free.
  if (!SAFE_METHODS.has(req.method)) {
    const csrfCookie = req.cookies?.[CSRF_COOKIE_NAME];
    const csrfHeader = req.get("x-csrf-token");
    if (!csrfCookie || csrfCookie !== csrfHeader || !verifyCsrfToken(session, csrfCookie)) {
      return _res.status(403).json({ error: "CSRF_INVALID" });
    }
  }

  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.user || !req.session) {
    return res.status(401).json({ error: "UNAUTHENTICATED" });
  }
  next();
}

export function requireInternalUser(req: Request, res: Response, next: NextFunction) {
  if (!req.user || req.user.type !== "INTERNAL") {
    return res.status(403).json({ error: "FORBIDDEN" });
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user || !req.user.isAdmin) {
    return res.status(403).json({ error: "FORBIDDEN" });
  }
  next();
}
