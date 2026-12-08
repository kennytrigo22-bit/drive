import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(3001),
  APP_BASE_URL: z.string().url(),

  DATABASE_URL: z.string().min(1),

  INTERNAL_EMAIL_DOMAIN: z.string().min(1),

  SESSION_COOKIE_SECRET: z.string().min(32),
  CSRF_SECRET: z.string().min(32),

  OTP_LENGTH: z.coerce.number().min(4).max(10).default(6),
  OTP_TTL_MINUTES: z.coerce.number().min(1).max(30).default(5),
  OTP_MAX_ATTEMPTS: z.coerce.number().min(1).max(20).default(5),
  OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().min(0).default(60),

  SESSION_MAX_DURATION_HOURS: z.coerce.number().min(1).default(72),

  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number().default(465),
  SMTP_SECURE: z.coerce.boolean().default(true),
  SMTP_USER: z.string().min(1),
  SMTP_PASSWORD: z.string().min(1),
  SMTP_FROM_NAME: z.string().default("EQUILIBRE DRIVE"),
  SMTP_FROM_EMAIL: z.string().email(),

  STORAGE_ROOT: z.string().min(1),
  STORAGE_TMP: z.string().min(1),

  MAX_UPLOAD_SIZE_MB: z.coerce.number().default(512),
  MAX_UPLOAD_CHUNK_SIZE_MB: z.coerce.number().default(8),

  RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().default(15),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().default(300),
  AUTH_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().default(10),

  BOOTSTRAP_ADMIN_EMAIL: z.string().email().optional(),

  // When set, Express serves the frontend's built static files (and falls back to
  // index.html for client-side routes) itself — the single-Node-process model o2switch's
  // "Setup Node.js App" expects. Left unset in local dev, where Vite serves the frontend.
  FRONTEND_DIST_PATH: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment configuration:");
  console.error(parsed.error.flatten().fieldErrors);
  throw new Error("Environment validation failed. Check your .env file against .env.example.");
}

export const env = parsed.data;
export const isProduction = env.NODE_ENV === "production";
