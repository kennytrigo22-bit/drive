import { useEffect, useState } from "react";

export function TextViewer({ blob }: { blob: Blob }) {
  const [text, setText] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    blob.text().then((content) => !cancelled && setText(content));
    return () => {
      cancelled = true;
    };
  }, [blob]);

  if (text === null) return <p className="p-6 text-sm text-ink-muted">Chargement…</p>;

  return (
    <div className="flex-1 overflow-auto bg-surface dark:bg-surface-dark p-8 flex justify-center">
      <pre className="bg-white text-ink max-w-3xl w-full rounded-lg shadow-sm p-6 text-sm whitespace-pre-wrap">
        {text}
      </pre>
    </div>
  );
}
