import os from "os";
import path from "path";
import fs from "fs/promises";
import crypto from "crypto";
import { describe, it, expect, afterEach } from "vitest";
import { validateUploadedFile, FileValidationError } from "@/utils/fileValidation";

// Padded past the signature bytes — file-type needs to read a few chunk headers
// past PNG's 8-byte magic number before it can confirm the format.
const PNG_SIGNATURE = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(32),
]);
const ZIP_SIGNATURE = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(32)]);
const PDF_SIGNATURE = Buffer.from("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n", "latin1");

const tmpFiles: string[] = [];

async function writeTempFile(bytes: Buffer): Promise<string> {
  const filePath = path.join(os.tmpdir(), `ed-fv-${crypto.randomUUID()}`);
  await fs.writeFile(filePath, bytes);
  tmpFiles.push(filePath);
  return filePath;
}

afterEach(async () => {
  await Promise.all(tmpFiles.splice(0).map((f) => fs.rm(f, { force: true })));
});

describe("validateUploadedFile", () => {
  it("rejects a blocked extension before even looking at the content", async () => {
    const tempPath = await writeTempFile(Buffer.from("MZ"));
    await expect(
      validateUploadedFile({ originalName: "tool.exe", tempPath })
    ).rejects.toBeInstanceOf(FileValidationError);
  });

  it("accepts a genuine PDF declared as .pdf", async () => {
    const tempPath = await writeTempFile(PDF_SIGNATURE);
    await expect(validateUploadedFile({ originalName: "contrat.pdf", tempPath })).resolves.toBeUndefined();
  });

  it("rejects an executable renamed to look like a PDF (signature mismatch)", async () => {
    const tempPath = await writeTempFile(Buffer.from("MZ\x90\x00\x03\x00\x00\x00", "latin1"));
    await expect(
      validateUploadedFile({ originalName: "facture.pdf", tempPath })
    ).rejects.toBeInstanceOf(FileValidationError);
  });

  it("rejects a PNG renamed to .jpg (signature mismatch across two real image formats)", async () => {
    const tempPath = await writeTempFile(PNG_SIGNATURE);
    await expect(
      validateUploadedFile({ originalName: "photo.jpg", tempPath })
    ).rejects.toBeInstanceOf(FileValidationError);
  });

  it("accepts a genuine PNG declared as .png", async () => {
    const tempPath = await writeTempFile(PNG_SIGNATURE);
    await expect(validateUploadedFile({ originalName: "photo.png", tempPath })).resolves.toBeUndefined();
  });

  it("accepts a zip-container Office document (.docx is itself a zip)", async () => {
    const tempPath = await writeTempFile(ZIP_SIGNATURE);
    await expect(validateUploadedFile({ originalName: "rapport.docx", tempPath })).resolves.toBeUndefined();
  });

  it("rejects a .docx whose content is not actually a zip at all", async () => {
    const tempPath = await writeTempFile(PNG_SIGNATURE);
    await expect(
      validateUploadedFile({ originalName: "rapport.docx", tempPath })
    ).rejects.toBeInstanceOf(FileValidationError);
  });

  it("never signature-checks text-based formats, so plain text content is fine", async () => {
    const tempPath = await writeTempFile(Buffer.from("just some plain text, no magic bytes here"));
    await expect(validateUploadedFile({ originalName: "notes.txt", tempPath })).resolves.toBeUndefined();
  });
});
