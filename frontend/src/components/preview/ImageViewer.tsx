import { useState } from "react";
import { ZoomIn, ZoomOut } from "lucide-react";

export function ImageViewer({ url, alt }: { url: string; alt: string }) {
  const [scale, setScale] = useState(1);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-2 px-4 py-2 border-b border-border-light dark:border-border-dark bg-white/60 dark:bg-surface-dark-elevated/60">
        <button onClick={() => setScale((s) => Math.max(0.2, s - 0.2))} className="p-1.5 rounded hover:bg-surface">
          <ZoomOut size={18} />
        </button>
        <span className="text-sm text-ink-muted w-12 text-center">{Math.round(scale * 100)}%</span>
        <button onClick={() => setScale((s) => Math.min(5, s + 0.2))} className="p-1.5 rounded hover:bg-surface">
          <ZoomIn size={18} />
        </button>
      </div>
      <div className="flex-1 overflow-auto flex items-center justify-center bg-surface dark:bg-surface-dark p-6">
        <img
          src={url}
          alt={alt}
          style={{ transform: `scale(${scale})`, transition: "transform 0.15s ease-out" }}
          className="max-w-full max-h-full object-contain"
        />
      </div>
    </div>
  );
}
