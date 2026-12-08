import { fromFile as fileTypeFromFile } from "file-type";
import { getExtension, isExtensionAllowed } from "@/utils/fileTypes";

/**
 * Office formats (docx/xlsx/pptx/odt/ods/odp) are themselves ZIP containers, so
 * `file-type` reports them as "zip" at the signature level — we accept that and
 * trust the extension for the specific Office kind.
 */
const ZIP_CONTAINER_EXTENSIONS = new Set(["docx", "xlsx", "pptx", "odt", "ods", "odp", "zip"]);

// Formats with no reliable magic-byte signature (plain text / XML-ish) — skip signature check.
const TEXT_BASED_EXTENSIONS = new Set(["txt", "csv", "svg", "rtf"]);

export class FileValidationError extends Error {
  constructor(message: string) {
    super(message);
  }
}

/**
 * Validates both the declared extension and, where possible, the file's real
 * binary signature — so a renamed `.exe` disguised as `.pdf` is rejected even
 * though the filename alone looks fine.
 */
export async function validateUploadedFile(params: { originalName: string; tempPath: string }): Promise<void> {
  const { originalName, tempPath } = params;
  const ext = getExtension(originalName);

  if (!isExtensionAllowed(originalName)) {
    throw new FileValidationError(`Le format ".${ext}" n'est pas autorisé.`);
  }

  if (TEXT_BASED_EXTENSIONS.has(ext)) return;

  const detected = await fileTypeFromFile(tempPath);

  if (!detected) {
    // Some legitimate legacy formats (old .doc/.ppt/.xls, some .mp3) don't always
    // resolve to a signature; we don't block them outright but nothing else to check.
    return;
  }

  if (ZIP_CONTAINER_EXTENSIONS.has(ext)) {
    if (detected.ext !== "zip") {
      throw new FileValidationError("Le contenu du fichier ne correspond pas à son extension.");
    }
    return;
  }

  if (detected.ext !== ext) {
    throw new FileValidationError(
      `Le contenu du fichier (détecté : ${detected.ext}) ne correspond pas à son extension déclarée (.${ext}).`
    );
  }
}
