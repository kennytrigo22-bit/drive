import { useEffect, useState } from "react";
import mammoth from "mammoth";

export function WordViewer({ blob }: { blob: Blob }) {
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    blob
      .arrayBuffer()
      .then((buffer) => mammoth.convertToHtml({ arrayBuffer: buffer }))
      .then((result) => {
        if (!cancelled) setHtml(result.value);
      })
      .catch(() => {
        if (!cancelled) setError("Ce document n'a pas pu être converti pour la prévisualisation.");
      });
    return () => {
      cancelled = true;
    };
  }, [blob]);

  if (error) return <p className="p-6 text-sm text-ink-muted">{error}</p>;
  if (!html) return <p className="p-6 text-sm text-ink-muted">Chargement du document…</p>;

  return (
    <div className="flex-1 overflow-auto bg-surface dark:bg-surface-dark p-8 flex justify-center">
      <div
        className="word-preview bg-white text-ink max-w-3xl w-full rounded-lg shadow-sm p-10 prose prose-sm"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}
