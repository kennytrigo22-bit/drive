import { useEffect, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut, RotateCw, Search } from "lucide-react";

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

export function PdfViewer({ url }: { url: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [scale, setScale] = useState(1.1);
  const [rotation, setRotation] = useState(0);
  const [query, setQuery] = useState("");
  const [matchingPages, setMatchingPages] = useState<number[] | null>(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    let cancelled = false;
    pdfjsLib.getDocument({ url, withCredentials: true }).promise.then((loaded) => {
      if (cancelled) return;
      setDoc(loaded);
      setPageCount(loaded.numPages);
    });
    return () => {
      cancelled = true;
    };
  }, [url]);

  useEffect(() => {
    if (!doc) return;
    let cancelled = false;
    doc.getPage(pageNumber).then(async (page) => {
      if (cancelled) return;
      const viewport = page.getViewport({ scale, rotation });
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const context = canvas.getContext("2d")!;
      await page.render({ canvasContext: context, viewport }).promise;
    });
    return () => {
      cancelled = true;
    };
  }, [doc, pageNumber, scale, rotation]);

  async function runSearch() {
    if (!doc || !query.trim()) {
      setMatchingPages(null);
      return;
    }
    setSearching(true);
    const found: number[] = [];
    const needle = query.trim().toLowerCase();
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      const text = content.items.map((item) => ("str" in item ? item.str : "")).join(" ").toLowerCase();
      if (text.includes(needle)) found.push(i);
    }
    setMatchingPages(found);
    setSearching(false);
    if (found.length > 0) setPageNumber(found[0]!);
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-2 px-4 py-2 border-b border-border-light dark:border-border-dark bg-white/60 dark:bg-surface-dark-elevated/60">
        <button
          onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
          disabled={pageNumber <= 1}
          className="p-1.5 rounded hover:bg-surface disabled:opacity-40"
        >
          <ChevronLeft size={18} />
        </button>
        <span className="text-sm text-ink-muted tabular-nums">
          Page {pageNumber} / {pageCount || "…"}
        </span>
        <button
          onClick={() => setPageNumber((p) => Math.min(pageCount, p + 1))}
          disabled={pageNumber >= pageCount}
          className="p-1.5 rounded hover:bg-surface disabled:opacity-40"
        >
          <ChevronRight size={18} />
        </button>

        <div className="w-px h-5 bg-border-light dark:bg-border-dark mx-1" />
        <button onClick={() => setScale((s) => Math.max(0.4, s - 0.2))} className="p-1.5 rounded hover:bg-surface">
          <ZoomOut size={18} />
        </button>
        <button onClick={() => setScale((s) => Math.min(3, s + 0.2))} className="p-1.5 rounded hover:bg-surface">
          <ZoomIn size={18} />
        </button>
        <button onClick={() => setRotation((r) => (r + 90) % 360)} className="p-1.5 rounded hover:bg-surface">
          <RotateCw size={18} />
        </button>

        <div className="w-px h-5 bg-border-light dark:bg-border-dark mx-1" />
        <div className="flex items-center gap-1 flex-1 max-w-xs">
          <Search size={16} className="text-ink-muted shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && runSearch()}
            placeholder="Rechercher dans le document…"
            className="w-full bg-transparent text-sm outline-none border-b border-transparent focus:border-brand-500"
          />
        </div>
        {matchingPages !== null && (
          <span className="text-xs text-ink-muted">
            {searching ? "Recherche…" : `${matchingPages.length} page(s)`}
          </span>
        )}
      </div>

      <div className="flex-1 overflow-auto flex items-center justify-center bg-surface dark:bg-surface-dark p-6">
        <canvas ref={canvasRef} className="shadow-lg bg-white" />
      </div>
    </div>
  );
}
