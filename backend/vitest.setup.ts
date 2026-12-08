import os from "os";
import path from "path";

// Minimal, valid env so importing `@/config/env` (and anything that pulls it in
// transitively) never touches a real database, SMTP server or .env file during tests.
process.env.NODE_ENV = "test";
process.env.APP_BASE_URL = "http://localhost:5173";
process.env.DATABASE_URL = "mysql://test:test@localhost:3306/equilibre_drive_test";
process.env.INTERNAL_EMAIL_DOMAIN = "equilibregroupe.com";
process.env.SESSION_COOKIE_SECRET = "a".repeat(32);
process.env.CSRF_SECRET = "b".repeat(32);
process.env.SMTP_HOST = "smtp.test.invalid";
process.env.SMTP_USER = "test";
process.env.SMTP_PASSWORD = "test";
process.env.SMTP_FROM_EMAIL = "no-reply@equilibregroupe.com";
process.env.STORAGE_ROOT = path.join(os.tmpdir(), "equilibre-drive-test-storage");
process.env.STORAGE_TMP = path.join(os.tmpdir(), "equilibre-drive-test-storage-tmp");
