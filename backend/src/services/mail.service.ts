import nodemailer from "nodemailer";
import { env } from "@/config/env";
import { prisma } from "@/config/prisma";

const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_SECURE,
  auth: {
    user: env.SMTP_USER,
    pass: env.SMTP_PASSWORD,
  },
});

const BRAND_GREEN = "#0B5D3B";
const BRAND_GREEN_ACCENT = "#1FA862";
const BRAND_ANTHRACITE = "#1C1F22";

/**
 * Escapes values that end up inside an e-mail's HTML body (file/folder names, display
 * names, a sharer's free-text message) so a crafted name like `<img src=x onerror=...>`
 * can never inject markup, links or tracking pixels into an otherwise trusted notification.
 */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function emailShell(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="fr">
  <body style="margin:0;padding:0;background:#F5F5F3;font-family:Segoe UI,Helvetica,Arial,sans-serif;">
    <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 0;">
      <tr><td align="center">
        <table width="480" cellpadding="0" cellspacing="0" style="background:#FFFFFF;border-radius:12px;overflow:hidden;border:1px solid #E5E5E2;">
          <tr><td style="background:${BRAND_GREEN};padding:24px 32px;">
            <span style="color:#FFFFFF;font-size:18px;font-weight:600;letter-spacing:0.3px;">ÉQUILIBRE DRIVE</span>
          </td></tr>
          <tr><td style="padding:32px;color:${BRAND_ANTHRACITE};font-size:15px;line-height:1.6;">
            <h1 style="font-size:20px;margin:0 0 16px;color:${BRAND_ANTHRACITE};">${title}</h1>
            ${bodyHtml}
          </td></tr>
          <tr><td style="padding:16px 32px;background:#FAFAF9;border-top:1px solid #E5E5E2;">
            <span style="color:#8A8D90;font-size:12px;">ÉQUILIBRE Groupe SAS — Ne pas répondre à cet e-mail.</span>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}

async function send(params: { to: string; subject: string; html: string; notificationId?: string }) {
  try {
    await transporter.sendMail({
      from: `"${env.SMTP_FROM_NAME}" <${env.SMTP_FROM_EMAIL}>`,
      to: params.to,
      subject: params.subject,
      html: params.html,
    });
    if (params.notificationId) {
      await prisma.notification.update({
        where: { id: params.notificationId },
        data: { emailSentAt: new Date() },
      });
    }
  } catch (error) {
    if (params.notificationId) {
      await prisma.notification.update({
        where: { id: params.notificationId },
        data: { emailError: error instanceof Error ? error.message : "Unknown SMTP error" },
      });
    }
    throw error;
  }
}

export async function sendOtpEmail(to: string, code: string, ttlMinutes: number): Promise<void> {
  const html = emailShell(
    "Votre code de connexion",
    `<p>Voici votre code de connexion à usage unique :</p>
     <p style="font-size:32px;font-weight:700;letter-spacing:6px;color:${BRAND_GREEN};margin:24px 0;">${code}</p>
     <p>Ce code expire dans ${ttlMinutes} minutes et ne peut être utilisé qu'une seule fois.</p>
     <p style="color:#8A8D90;font-size:13px;">Si vous n'avez pas demandé ce code, ignorez cet e-mail.</p>`
  );
  await send({ to, subject: "Votre code de connexion ÉQUILIBRE DRIVE", html });
}

export async function sendShareNotificationEmail(params: {
  to: string;
  itemName: string;
  sharedByName: string;
  accessLevel: string;
  link: string;
  message?: string;
  notificationId?: string;
}): Promise<void> {
  const safeSharedByName = escapeHtml(params.sharedByName);
  const safeItemName = escapeHtml(params.itemName);
  const safeMessage = params.message ? escapeHtml(params.message) : undefined;

  const html = emailShell(
    "Un document a été partagé avec vous",
    `<p><strong>${safeSharedByName}</strong> vous a donné accès à :</p>
     <p style="font-size:17px;font-weight:600;margin:12px 0;">${safeItemName}</p>
     <p>Niveau d'accès : <strong>${escapeHtml(params.accessLevel)}</strong></p>
     ${safeMessage ? `<p style="background:#FAFAF9;padding:12px;border-radius:8px;">${safeMessage}</p>` : ""}
     <p style="margin-top:24px;">
       <a href="${params.link}" style="background:${BRAND_GREEN_ACCENT};color:#FFFFFF;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;">Accéder au document</a>
     </p>`
  );
  await send({
    to: params.to,
    subject: `${params.sharedByName} a partagé "${params.itemName}" avec vous`,
    html,
    notificationId: params.notificationId,
  });
}

export async function sendSecurityAlertEmail(to: string, message: string): Promise<void> {
  const html = emailShell("Alerte de sécurité", `<p>${escapeHtml(message)}</p>`);
  await send({ to, subject: "Alerte de sécurité — ÉQUILIBRE DRIVE", html });
}
