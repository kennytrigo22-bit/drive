import { useEffect, useState, useCallback } from "react";
import JSZip from "jszip";
import { ChevronLeft, ChevronRight, Maximize2, Minimize2 } from "lucide-react";

interface Slide {
  title: string | null;
  lines: string[];
}

/** Minimal client-side PPTX reader: extracts text runs per slide from the raw XML
 * (no server-side conversion is available on o2switch). Layout/graphics are not
 * reproduced — this gives a readable outline of each slide's content and lets
 * people navigate the deck without downloading it. */
async function extractSlides(blob: Blob): Promise<Slide[]> {
  const zip = await JSZip.loadAsync(blob);
  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml/)![1]!, 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml/)![1]!, 10);
      return na - nb;
    });

  const slides: Slide[] = [];
  for (const path of slideFiles) {
    const xml = await zip.files[path]!.async("text");
    const parser = new DOMParser();
    const doc = parser.parseFromString(xml, "application/xml");
    const textNodes = Array.from(doc.getElementsByTagName("a:t"));
    const lines = textNodes.map((node) => node.textContent?.trim() ?? "").filter(Boolean);
    slides.push({ title: lines[0] ?? null, lines: lines.slice(1) });
  }
  return slides;
}

export function PowerPointViewer({ blob }: { blob: Blob }) {
  const [slides, setSlides] = useState<Slide[] | null>(null);
  const [index, setIndex] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    extractSlides(blob)
      .then((s) => !cancelled && setSlides(s))
      .catch(() => !cancelled && setError("Cette présentation n'a pas pu être lue pour la prévisualisation."));
    return () => {
      cancelled = true;
    };
  }, [blob]);

  const goTo = useCallback((delta: number) => {
    setIndex((i) => Math.max(0, Math.min((slides?.length ?? 1) - 1, i + delta)));
  }, [slides]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "ArrowRight") goTo(1);
      if (e.key === "ArrowLeft") goTo(-1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo]);

  if (error) return <p className="p-6 text-sm text-ink-muted">{error}</p>;
  if (!slides) return <p className="p-6 text-sm text-ink-muted">Chargement de la présentation…</p>;

  const slide = slides[index];

  return (
    <div className={`flex flex-col h-full ${fullscreen ? "fixed inset-0 z-50 bg-surface-dark" : ""}`}>
      <div className="flex items-center justify-center gap-3 px-4 py-6 flex-1">
        <button onClick={() => goTo(-1)} disabled={index === 0} className="p-2 rounded-full hover:bg-white/10 disabled:opacity-30">
          <ChevronLeft className="text-ink dark:text-ink-inverted" />
        </button>

        <div className="aspect-[16/9] w-full max-w-3xl bg-white rounded-xl shadow-lg p-10 flex flex-col overflow-auto">
          {slide?.title && <h2 className="text-2xl font-semibold text-ink mb-4">{slide.title}</h2>}
          <ul className="space-y-2">
            {slide?.lines.map((line, i) => (
              <li key={i} className="text-ink-muted text-base">{line}</li>
            ))}
          </ul>
          {!slide?.title && slide?.lines.length === 0 && (
            <p className="text-ink-muted text-sm italic">Diapositive sans texte extrait.</p>
          )}
        </div>

        <button
          onClick={() => goTo(1)}
          disabled={index >= slides.length - 1}
          className="p-2 rounded-full hover:bg-white/10 disabled:opacity-30"
        >
          <ChevronRight className="text-ink dark:text-ink-inverted" />
        </button>
      </div>

      <div className="flex items-center justify-center gap-4 pb-4 text-sm text-ink-muted">
        <span>
          Diapositive {index + 1} / {slides.length}
        </span>
        <button onClick={() => setFullscreen((f) => !f)} className="p-1.5 rounded hover:bg-white/10">
          {fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
      </div>
    </div>
  );
}
