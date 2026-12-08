import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";

const MAX_ROWS_RENDERED = 500;

export function ExcelViewer({ blob, extension }: { blob: Blob; extension: string }) {
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [activeSheet, setActiveSheet] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    blob
      .arrayBuffer()
      .then((buffer) => {
        const type = extension === "csv" ? "string" : "array";
        const data = extension === "csv" ? new TextDecoder("utf-8").decode(buffer) : buffer;
        const wb = XLSX.read(data, { type });
        if (!cancelled) setWorkbook(wb);
      })
      .catch(() => {
        if (!cancelled) setError("Ce classeur n'a pas pu être lu pour la prévisualisation.");
      });
    return () => {
      cancelled = true;
    };
  }, [blob, extension]);

  const sheetHtml = useMemo(() => {
    if (!workbook) return null;
    const sheetName = workbook.SheetNames[activeSheet];
    if (!sheetName) return null;
    const sheet = workbook.Sheets[sheetName]!;

    const range = XLSX.utils.decode_range(sheet["!ref"] || "A1");
    const truncated = range.e.r + 1 > MAX_ROWS_RENDERED;
    if (truncated) range.e.r = MAX_ROWS_RENDERED - 1;

    const html = XLSX.utils.sheet_to_html(sheet, { editable: false });
    return { html, truncated };
  }, [workbook, activeSheet]);

  if (error) return <p className="p-6 text-sm text-ink-muted">{error}</p>;
  if (!workbook) return <p className="p-6 text-sm text-ink-muted">Chargement du classeur…</p>;

  return (
    <div className="flex flex-col h-full">
      {workbook.SheetNames.length > 1 && (
        <div className="flex gap-1 px-3 pt-2 border-b border-border-light dark:border-border-dark overflow-x-auto bg-white/60 dark:bg-surface-dark-elevated/60">
          {workbook.SheetNames.map((name, i) => (
            <button
              key={name}
              onClick={() => setActiveSheet(i)}
              className={`px-3 py-1.5 text-sm rounded-t-md whitespace-nowrap ${
                i === activeSheet ? "bg-brand-500 text-white" : "text-ink-muted hover:bg-surface"
              }`}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <div className="flex-1 overflow-auto p-4 bg-surface dark:bg-surface-dark">
        {sheetHtml?.truncated && (
          <p className="text-xs text-ink-muted mb-2">
            Affichage limité aux {MAX_ROWS_RENDERED} premières lignes — téléchargez le fichier pour le consulter en
            entier.
          </p>
        )}
        <div
          className="excel-preview bg-white rounded-lg shadow-sm overflow-auto [&_table]:border-collapse [&_td]:border [&_td]:border-border-light [&_td]:px-2 [&_td]:py-1 [&_td]:text-sm"
          dangerouslySetInnerHTML={{ __html: sheetHtml?.html ?? "" }}
        />
      </div>
    </div>
  );
}
