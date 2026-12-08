import type { User, UserSession } from "@prisma/client";

declare global {
  namespace Express {
    interface Request {
      user?: User;
      session?: UserSession;
      csrfToken?: string;
    }
  }
}

export {};
