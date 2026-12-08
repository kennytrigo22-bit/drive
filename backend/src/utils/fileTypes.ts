/**
 * Extensions acceptées à l'import, regroupées comme dans le cahier des charges.
 * Les formats non pris en charge pour la prévisualisation sont tout de même
 * stockés/téléchargeables — cette liste ne limite pas la prévisualisation,
 * seulement ce qui est acceptable à l'upload.
 */
export const ACCEPTED_EXTENSIONS = new Set([
  // Documents
  "pdf", "doc", "docx", "txt", "rtf", "odt",
  // Tableurs
  "xls", "xlsx", "csv", "ods",
  // Présentations
  "ppt", "pptx", "odp",
  // Images
  "png", "jpg", "jpeg", "webp", "gif", "svg",
  // Archives
  "zip", "rar", "7z",
  // Médias
  "mp4", "mp3", "wav", "mov",
]);

/** Extensions dont l'exécution par un navigateur ou un OS serait dangereuse — toujours refusées. */
export const BLOCKED_EXTENSIONS = new Set([
  "exe", "bat", "cmd", "com", "msi", "sh", "ps1", "vbs", "js", "jse", "wsf", "scr", "jar", "app", "dmg",
]);

export function getExtension(filename: string): string {
  const parts = filename.toLowerCase().split(".");
  return parts.length > 1 ? parts.pop()! : "";
}

export function isExtensionAllowed(filename: string): boolean {
  const ext = getExtension(filename);
  if (!ext || BLOCKED_EXTENSIONS.has(ext)) return false;
  return ACCEPTED_EXTENSIONS.has(ext);
}

/** File extensions whose real content can be verified by magic-byte signature via `file-type`. */
export const PREVIEWABLE_EXTENSIONS = new Set([
  "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx",
  "png", "jpg", "jpeg", "webp", "gif", "svg",
  "mp4", "mp3", "wav", "mov", "txt", "csv",
]);
