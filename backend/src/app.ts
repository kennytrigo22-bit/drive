// Prisma represents BigInt columns (file sizes, quotas) as native JS BigInt, which
// JSON.stringify cannot serialize by default — express's res.json would throw on any
// response containing one. Serializing as a string keeps exact byte values intact
// (a plain number would lose precision above 2^53 bytes, i.e. multi-petabyte files).
(BigInt.prototype as unknown as { toJSON: () => string }).toJSON = function () {
  return this.toString();
};

import path from "path";
import express from "express";
import cookieParser from "cookie-parser";
import compression from "compression";
import { securityHeaders, corsMiddleware, globalRateLimiter } from "@/middlewares/security";
import { attachSession } from "@/middlewares/auth";
import { errorHandler, notFoundHandler } from "@/middlewares/errorHandler";
import { apiRouter } from "@/routes";
import { env } from "@/config/env";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  app.use(securityHeaders);
  app.use(corsMiddleware);
  app.use(compression());
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());
  app.use(globalRateLimiter);
  app.use(attachSession);

  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.use("/api", apiRouter);

  // Single-process deployment (o2switch): Express also serves the frontend's build
  // and falls back to index.html for any client-side route (e.g. "/s/:token", the
  // public share page) that isn't a real static asset — never for an /api path,
  // which must keep producing a JSON 404 below instead.
  if (env.FRONTEND_DIST_PATH) {
    // `res.sendFile` requires an absolute path (or an explicit `root`) — resolve once
    // so a relative FRONTEND_DIST_PATH in `.env` doesn't throw at request time.
    const frontendDistPath = path.resolve(env.FRONTEND_DIST_PATH);
    app.use(express.static(frontendDistPath, { index: false }));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api")) return next();
      res.sendFile(path.join(frontendDistPath, "index.html"));
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
