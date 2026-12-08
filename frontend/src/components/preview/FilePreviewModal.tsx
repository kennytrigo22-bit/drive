import { lazy, Suspense, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Download } from "lucide-react";
import { getFileKind } from "@/lib/fileKind";
import { fileDownloadUrl, fetchFileBlob } from "@/lib/drive";
import type { FileItem } from "@/types/drive";
import { ImageViewer } from "@/components/preview/ImageViewer";
import { MediaViewer } from "@/components/preview/MediaViewer";

// Each of these pulls in a heavy parsing library (pdf.js, mammoth, xlsx, jszip) —
// loaded on demand only when a file of that kind is actually opened, so the main
// app bundle stays light.
const PdfViewer = lazy(() => import("@/components/preview/PdfViewer").then((m) => ({ default: m.PdfViewer })));
const WordViewer = lazy(() => import("@/components/preview/WordViewer").then((m) => ({ default: m.WordViewer })));
const ExcelViewer = lazy(() => import("@/components/preview/ExcelViewer").then((m) => ({ default: m.ExcelViewer })));
const PowerPointViewer = lazy(() =>
  import("@/components/preview/PowerPointViewer").then((m) => ({ default: m.PowerPointViewer }))
);
const TextViewer = lazy(() => import("@/components/preview/TextViewer").then((m) => ({ default: m.TextViewer })));

const BLOB_BASED_KINDS = new Set(["word", "excel", "powerpoint", "text"]);

export function FilePreviewModal({ file, onClose }: { file: FileItem; onClose: () => void }) {
  const kind = getFileKind(file.extension);
  const url = fileDownloadUrl(file.id);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!BLOB_BASED_KINDS.has(kind)) return;
    let cancelled = false;
    fetchFileBlob(file.id)
      .then((b) => !cancelled && setBlob(b))
      .catch(() => !cancelled && setError("Impossible de charger ce fichier."));
    return () => {
      cancelled = true;
    };
  }, [file.id, kind]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-40 bg-black/60 flex items-center justify-center p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.97 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => e.stopPropagation()}
          className="bg-surface dark:bg-surface-dark w-full h-full max-w-6xl max-h-[90vh] rounded-2xl overflow-hidden flex flex-col shadow-2xl"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-border-light dark:border-border-dark bg-white dark:bg-surface-dark-elevated">
            <span className="text-sm font-medium text-ink dark:text-ink-inverted truncate">{file.name}</span>
            <div className="flex items-center gap-2">
              <a
                href={url}
                download={file.name}
                className="p-1.5 rounded hover:bg-surface text-ink-muted"
                title="Télécharger"
              >
                <Download size={18} />
              </a>
              <button onClick={onClose} className="p-1.5 rounded hover:bg-surface text-ink-muted" title="Fermer">
                <X size={18} />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-hidden flex flex-col">
            {error && <p className="p-6 text-sm text-red-600">{error}</p>}
            <Suspense fallback={<p className="p-6 text-sm text-ink-muted">Chargement du visualiseur…</p>}>
              {!error && kind === "pdf" && <PdfViewer url={url} />}
              {!error && kind === "image" && <ImageViewer url={url} alt={file.name} />}
              {!error && (kind === "video" || kind === "audio") && <MediaViewer url={url} kind={kind} />}
              {!error && kind === "word" && blob && <WordViewer blob={blob} />}
              {!error && kind === "excel" && blob && <ExcelViewer blob={blob} extension={file.extension} />}
              {!error && kind === "powerpoint" && blob && <PowerPointViewer blob={blob} />}
              {!error && kind === "text" && blob && <TextViewer blob={blob} />}
            </Suspense>
            {!error && kind === "other" && (
              <div className="flex-1 flex items-center justify-center p-10 text-center">
                <p className="text-sm text-ink-muted">
                  La prévisualisation n'est pas disponible pour ce type de fichier. Téléchargez-le pour l'ouvrir.
                </p>
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
