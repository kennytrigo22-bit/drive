import { useEffect, useState } from "react";
import { Folder, FileText, Lock, Download } from "lucide-react";
import { api } from "@/lib/api";
import { formatBytes } from "@/lib/format";

interface LinkView {
  requiresPassword: boolean;
  itemType: "folder" | "file";
  itemName?: string;
  allowDownload?: boolean;
  folder?: { id: string; name: string };
  folders?: { id: string; name: string }[];
  files?: { id: string; name: string; sizeBytes: string }[];
  file?: { id: string; name: string; sizeBytes: string; mimeType: string };
}

export function PublicSharePage({ token }: { token: string }) {
  const [data, setData] = useState<LinkView | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const { data: result } = await api.get(`/s/${token}`);
      setData(result);
    } catch {
      setError("Ce lien n'existe pas ou a expiré.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [token]);

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.post(`/s/${token}/unlock`, { password });
      await load();
    } catch {
      setError("Mot de passe incorrect.");
    }
  }

  function downloadUrl(fileId?: string) {
    return fileId ? `/api/s/${token}/files/${fileId}/download` : `/api/s/${token}/download`;
  }

  return (
    <div className="min-h-screen bg-surface dark:bg-surface-dark flex items-center justify-center p-4">
      <div className="w-full max-w-lg">
        <div className="flex items-center gap-2 mb-6 justify-center">
          <img src="/favicon.png" className="w-8 h-8 rounded-lg" alt="" />
          <span className="font-semibold text-ink dark:text-ink-inverted">EQUILIBRE DRIVE</span>
        </div>

        <div className="bg-white dark:bg-surface-dark-elevated border border-border-light dark:border-border-dark rounded-2xl p-6 shadow-sm">
          {loading && <p className="text-sm text-ink-muted text-center">Chargement…</p>}

          {!loading && error && <p className="text-sm text-red-600 text-center">{error}</p>}

          {!loading && !error && data?.requiresPassword && (
            <form onSubmit={handleUnlock} className="space-y-3">
              <div className="flex items-center gap-2 text-ink-muted">
                <Lock size={18} />
                <p className="text-sm">« {data.itemName} » est protégé par un mot de passe.</p>
              </div>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mot de passe"
                className="w-full rounded-lg border border-border-light dark:border-border-dark bg-transparent px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-brand-500"
              />
              <button type="submit" className="w-full rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-sm py-2">
                Accéder
              </button>
            </form>
          )}

          {!loading && !error && data && !data.requiresPassword && data.itemType === "folder" && (
            <div>
              <div className="flex items-center gap-2 mb-4">
                <Folder className="text-brand-500" size={20} />
                <h1 className="text-sm font-medium text-ink dark:text-ink-inverted">{data.folder?.name}</h1>
              </div>
              <ul className="space-y-1.5">
                {data.folders?.map((f) => (
                  <li key={f.id} className="flex items-center gap-2 px-3 py-2 text-sm text-ink-muted bg-surface rounded-lg">
                    <Folder size={16} className="text-brand-500" /> {f.name}
                  </li>
                ))}
                {data.files?.map((f) => (
                  <li key={f.id} className="flex items-center gap-2 px-3 py-2 text-sm bg-surface rounded-lg">
                    <FileText size={16} className="text-ink-muted" />
                    <span className="flex-1 text-ink dark:text-ink-inverted truncate">{f.name}</span>
                    <span className="text-xs text-ink-muted">{formatBytes(f.sizeBytes)}</span>
                    {data.allowDownload && (
                      <a href={downloadUrl(f.id)} download className="text-brand-600">
                        <Download size={15} />
                      </a>
                    )}
                  </li>
                ))}
                {(!data.folders || data.folders.length === 0) && (!data.files || data.files.length === 0) && (
                  <p className="text-sm text-ink-muted text-center py-6">Ce dossier est vide.</p>
                )}
              </ul>
            </div>
          )}

          {!loading && !error && data && !data.requiresPassword && data.itemType === "file" && data.file && (
            <div className="flex items-center gap-3">
              <FileText className="text-ink-muted" size={24} />
              <div className="flex-1 min-w-0">
                <p className="text-sm text-ink dark:text-ink-inverted truncate">{data.file.name}</p>
                <p className="text-xs text-ink-muted">{formatBytes(data.file.sizeBytes)}</p>
              </div>
              {data.allowDownload && (
                <a href={downloadUrl()} download className="rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-sm px-3 py-2">
                  Télécharger
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
