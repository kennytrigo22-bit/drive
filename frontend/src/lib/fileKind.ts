export type FileKind = "pdf" | "word" | "excel" | "powerpoint" | "image" | "video" | "audio" | "text" | "other";

const EXT_TO_KIND: Record<string, FileKind> = {
  pdf: "pdf",
  doc: "word", docx: "word", odt: "word", rtf: "word",
  xls: "excel", xlsx: "excel", csv: "excel", ods: "excel",
  ppt: "powerpoint", pptx: "powerpoint", odp: "powerpoint",
  png: "image", jpg: "image", jpeg: "image", webp: "image", gif: "image", svg: "image",
  mp4: "video", mov: "video",
  mp3: "audio", wav: "audio",
  txt: "text",
};

export function getFileKind(extension: string): FileKind {
  return EXT_TO_KIND[extension.toLowerCase()] ?? "other";
}

export function isPreviewable(extension: string): boolean {
  return getFileKind(extension) !== "other";
}
