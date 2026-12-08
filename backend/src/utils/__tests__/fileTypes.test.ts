import { describe, it, expect } from "vitest";
import { getExtension, isExtensionAllowed, ACCEPTED_EXTENSIONS, BLOCKED_EXTENSIONS } from "@/utils/fileTypes";

describe("getExtension", () => {
  it("lowercases and returns the last extension segment", () => {
    expect(getExtension("Rapport.PDF")).toBe("pdf");
    expect(getExtension("archive.tar.gz")).toBe("gz");
  });

  it("returns an empty string when there is no extension", () => {
    expect(getExtension("README")).toBe("");
  });
});

describe("isExtensionAllowed", () => {
  it("accepts every extension on the allow-list", () => {
    for (const ext of ACCEPTED_EXTENSIONS) {
      expect(isExtensionAllowed(`file.${ext}`)).toBe(true);
    }
  });

  it("rejects every explicitly blocked, executable extension even if never seen before", () => {
    for (const ext of BLOCKED_EXTENSIONS) {
      expect(isExtensionAllowed(`malware.${ext}`)).toBe(false);
    }
  });

  it("rejects a disguised executable with a double extension, since only the final one counts", () => {
    // "invoice.pdf.exe" is a classic disguise trick — the real (last) extension is .exe.
    expect(isExtensionAllowed("invoice.pdf.exe")).toBe(false);
  });

  it("rejects files with no extension at all", () => {
    expect(isExtensionAllowed("noextension")).toBe(false);
  });

  it("rejects an extension that is neither accepted nor explicitly blocked", () => {
    expect(isExtensionAllowed("script.py")).toBe(false);
  });

  it("is case-insensitive", () => {
    expect(isExtensionAllowed("Document.PDF")).toBe(true);
    expect(isExtensionAllowed("virus.EXE")).toBe(false);
  });
});
