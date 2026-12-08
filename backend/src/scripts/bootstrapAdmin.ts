/**
 * One-time installation script: promotes the account at BOOTSTRAP_ADMIN_EMAIL
 * (from .env) to administrator. There is no hardcoded password anywhere in this
 * system — the account authenticates the same way as everyone else, via an
 * OTP e-mailed on login. Run manually after deployment:
 *
 *   npm run bootstrap:admin
 */
import "dotenv/config";
import { prisma } from "@/config/prisma";
import { env } from "@/config/env";

async function main() {
  const email = env.BOOTSTRAP_ADMIN_EMAIL;
  if (!email) {
    console.error("Set BOOTSTRAP_ADMIN_EMAIL in .env before running this script.");
    process.exit(1);
  }

  if (!email.toLowerCase().endsWith(`@${env.INTERNAL_EMAIL_DOMAIN.toLowerCase()}`)) {
    console.error(`BOOTSTRAP_ADMIN_EMAIL must be on the internal domain (@${env.INTERNAL_EMAIL_DOMAIN}).`);
    process.exit(1);
  }

  const user = await prisma.user.upsert({
    where: { email },
    update: { isAdmin: true, status: "ACTIVE" },
    create: { email, displayName: email.split("@")[0]!, type: "INTERNAL", isAdmin: true },
  });

  console.log(`✔ ${user.email} is now an administrator.`);
  console.log("They can sign in normally from the login page — a code will be e-mailed to them.");
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
