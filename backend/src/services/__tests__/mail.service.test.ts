import { describe, it, expect, vi, beforeEach } from "vitest";

const { sendMail, notificationUpdate } = vi.hoisted(() => ({
  sendMail: vi.fn().mockResolvedValue(undefined),
  notificationUpdate: vi.fn(),
}));

vi.mock("nodemailer", () => ({
  default: { createTransport: () => ({ sendMail }) },
}));

vi.mock("@/config/prisma", () => ({
  prisma: { notification: { update: notificationUpdate } },
}));

import { sendShareNotificationEmail, sendSecurityAlertEmail } from "@/services/mail.service";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("sendShareNotificationEmail", () => {
  it("escapes a malicious item name so it cannot inject markup into the HTML e-mail", async () => {
    await sendShareNotificationEmail({
      to: "victim@equilibregroupe.com",
      itemName: '<img src=x onerror=alert(1)>Rapport',
      sharedByName: "Jean Dupont",
      accessLevel: "VIEWER",
      link: "https://drive.equilibregroupe.com/folders/abc",
    });

    const html = sendMail.mock.calls[0]![0].html as string;
    expect(html).not.toContain("<img src=x onerror=alert(1)>");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;Rapport");
  });

  it("escapes a malicious display name", async () => {
    await sendShareNotificationEmail({
      to: "victim@equilibregroupe.com",
      itemName: "Budget.xlsx",
      sharedByName: '<script>alert(1)</script>',
      accessLevel: "EDITOR",
      link: "https://drive.equilibregroupe.com/files/xyz",
    });

    const html = sendMail.mock.calls[0]![0].html as string;
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  it("escapes a malicious free-text share message", async () => {
    await sendShareNotificationEmail({
      to: "victim@equilibregroupe.com",
      itemName: "Contrat.pdf",
      sharedByName: "Jean Dupont",
      accessLevel: "VIEWER",
      link: "https://drive.equilibregroupe.com/files/xyz",
      message: '<a href="https://evil.example">Cliquez ici</a>',
    });

    const html = sendMail.mock.calls[0]![0].html as string;
    expect(html).not.toContain('<a href="https://evil.example">');
  });

  it("still renders a legitimate name and message untouched (no over-escaping of plain text)", async () => {
    await sendShareNotificationEmail({
      to: "victim@equilibregroupe.com",
      itemName: "Rapport annuel 2026.pdf",
      sharedByName: "Jean Dupont",
      accessLevel: "VIEWER",
      link: "https://drive.equilibregroupe.com/files/xyz",
      message: "Voici le document discuté en réunion.",
    });

    const html = sendMail.mock.calls[0]![0].html as string;
    expect(html).toContain("Rapport annuel 2026.pdf");
    expect(html).toContain("Jean Dupont");
    expect(html).toContain("Voici le document discuté en réunion.");
  });
});

describe("sendSecurityAlertEmail", () => {
  it("escapes markup in the alert message", async () => {
    await sendSecurityAlertEmail("admin@equilibregroupe.com", "<b>Compromised</b> session detected");
    const html = sendMail.mock.calls[0]![0].html as string;
    expect(html).not.toContain("<b>Compromised</b>");
  });
});
