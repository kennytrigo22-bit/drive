import { useCallback, useEffect, useState } from "react";
import {
  Folder, FileText, Upload, FolderPlus, Star, Trash2, Download, LogOut, ShieldCheck, Share2, Users, SendHorizontal,
} from "lucide-react";
import {
  listFolder, createFolder, deleteFolder, deleteFile, uploadFiles,
  toggleFileFavorite, toggleFolderFavorite, getBreadcrumb, fileDownloadUrl,
} from "@/lib/drive";
import { listSharedWithMe, listSharedByMe, revokeShare } from "@/lib/share";
import { formatBytes } from "@/lib/format";
import { isPreviewable } from "@/lib/fileKind";
import { api } from "@/lib/api";
import type { FolderItem, FileItem, BreadcrumbEntry } from "@/types/drive";
import type { ShareInfo } from "@/types/share";
import { FilePreviewModal } from "@/components/preview/FilePreviewModal";
import { ShareModal } from "@/components/share/ShareModal";
import type { AuthUser } from "@/types/auth";

type View = "mydrive" | "sharedWithMe" | "sharedByMe";

export function DrivePage({
  user,
  onLogout,
  onOpenAdmin,
}: {
  user: AuthUser;
  onLogout: () => void;
  onOpenAdmin: () => void;
}) {
  const [view, setView] = useState<View>("mydrive");
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [breadcrumb, setBreadcrumb] = useState<BreadcrumbEntry[]>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [sharedByMe, setSharedByMe] = useState<ShareInfo[]>([]);
  const [previewFile, setPreviewFile] = useState<FileItem | null>(null);
  const [shareTarget, setShareTarget] = useState<{ folderId?: string; fileId?: string; name: string; isFolder: boolean } | null>(null);
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    if (view === "mydrive") {
      const result = await listFolder(currentFolderId);
      setFolders(result.folders);
      setFiles(result.files);
      setBreadcrumb(currentFolderId ? await getBreadcrumb(currentFolderId) : []);
    } else if (view === "sharedWithMe") {
      const result = await listSharedWithMe();
      setFolders(result.folders);
      setFiles(result.files);
    } else {
      setSharedByMe(await listSharedByMe());
    }
    setLoading(false);
  }, [view, currentFolderId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  function goToMyDrive(folderId: string | null = null) {
    setView("mydrive");
    setCurrentFolderId(folderId);
  }

  async function handleCreateFolder() {
    const name = window.prompt("Nom du nouveau dossier");
    if (!name) return;
    await createFolder(name, currentFolderId);
    refresh();
  }

  async function handleUpload(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setUploadPercent(0);
    try {
      const result = await uploadFiles({ folderId: currentFolderId, fileList, onProgress: setUploadPercent });
      if (result.errors.length > 0) {
        window.alert(result.errors.map((e) => `${e.fileName} : ${e.message}`).join("\n"));
      }
    } finally {
      setUploadPercent(null);
      refresh();
    }
  }

  async function handleDeleteFolder(folder: FolderItem) {
    if (!window.confirm(`Déplacer "${folder.name}" vers la corbeille ?`)) return;
    await deleteFolder(folder.id);
    refresh();
  }

  async function handleDeleteFile(file: FileItem) {
    if (!window.confirm(`Déplacer "${file.name}" vers la corbeille ?`)) return;
    await deleteFile(file.id);
    refresh();
  }

  async function handleLogout() {
    await api.post("/auth/logout");
    onLogout();
  }

  const canModify = view === "mydrive";

  return (
    <div className="min-h-screen bg-surface dark:bg-surface-dark flex">
      <aside className="w-56 border-r border-border-light dark:border-border-dark p-4 hidden md:flex md:flex-col gap-1">
        <div className="flex items-center gap-2 mb-6 px-2">
          <img src="/favicon.png" className="w-7 h-7 rounded-lg" alt="" />
          <span className="font-semibold text-ink dark:text-ink-inverted text-sm">ÉQUILIBRE DRIVE</span>
        </div>
        <SidebarItem icon={<Folder size={16} />} label="Mon Drive" active={view === "mydrive"} onClick={() => goToMyDrive(null)} />
        <SidebarItem icon={<Users size={16} />} label="Partagés avec moi" active={view === "sharedWithMe"} onClick={() => setView("sharedWithMe")} />
        <SidebarItem icon={<SendHorizontal size={16} />} label="Partagés par moi" active={view === "sharedByMe"} onClick={() => setView("sharedByMe")} />
        <div className="flex-1" />
        {user.isAdmin && (
          <SidebarItem icon={<ShieldCheck size={16} />} label="Administration" onClick={onOpenAdmin} />
        )}
        <div className="px-2 py-2 border-t border-border-light dark:border-border-dark text-xs text-ink-muted truncate">
          {user.email}
        </div>
        <SidebarItem icon={<LogOut size={16} />} label="Déconnexion" onClick={handleLogout} />
      </aside>

      <main className="flex-1 flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border-light dark:border-border-dark">
          {view === "mydrive" ? (
            <nav className="flex items-center gap-1 text-sm text-ink-muted">
              <button onClick={() => goToMyDrive(null)} className="hover:text-ink dark:hover:text-ink-inverted">
                Mon Drive
              </button>
              {breadcrumb.map((entry) => (
                <span key={entry.id} className="flex items-center gap-1">
                  <span>/</span>
                  <button onClick={() => goToMyDrive(entry.id)} className="hover:text-ink dark:hover:text-ink-inverted">
                    {entry.name}
                  </button>
                </span>
              ))}
            </nav>
          ) : (
            <h1 className="text-sm font-medium text-ink dark:text-ink-inverted">
              {view === "sharedWithMe" ? "Partagés avec moi" : "Partagés par moi"}
            </h1>
          )}

          {canModify && (
            <div className="flex items-center gap-2">
              <button
                onClick={handleCreateFolder}
                className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border border-border-light dark:border-border-dark hover:bg-surface-dark-elevated/5"
              >
                <FolderPlus size={16} /> Nouveau dossier
              </button>
              <label className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg bg-brand-500 text-white hover:bg-brand-600 cursor-pointer">
                <Upload size={16} /> Importer
                <input type="file" multiple className="hidden" onChange={(e) => handleUpload(e.target.files)} />
              </label>
            </div>
          )}
        </div>

        {uploadPercent !== null && (
          <div className="px-6 py-2">
            <div className="h-1.5 rounded-full bg-border-light overflow-hidden">
              <div className="h-full bg-brand-accent transition-all" style={{ width: `${uploadPercent}%` }} />
            </div>
          </div>
        )}

        <div className="flex-1 overflow-auto p-6">
          {loading ? (
            <p className="text-sm text-ink-muted">Chargement…</p>
          ) : view === "sharedByMe" ? (
            <SharedByMeList shares={sharedByMe} onRevoke={(id) => revokeShare(id).then(refresh)} />
          ) : folders.length === 0 && files.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-center text-ink-muted">
              <Folder size={40} className="mb-3 opacity-40" />
              <p className="text-sm">
                {view === "sharedWithMe" ? "Rien n'a encore été partagé avec vous." : "Ce dossier est vide."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {folders.map((folder) => (
                <div
                  key={folder.id}
                  onDoubleClick={() => goToMyDrive(folder.id)}
                  className="group flex items-center gap-3 p-3 rounded-xl border border-border-light dark:border-border-dark bg-white dark:bg-surface-dark-elevated hover:shadow-sm cursor-pointer"
                >
                  <Folder className="text-brand-500 shrink-0" size={22} />
                  <span className="text-sm text-ink dark:text-ink-inverted truncate flex-1">{folder.name}</span>
                  {canModify && (
                    <>
                      <button
                        onClick={(e) => { e.stopPropagation(); setShareTarget({ folderId: folder.id, name: folder.name, isFolder: true }); }}
                        className="opacity-0 group-hover:opacity-100 text-ink-muted hover:text-brand-500"
                      >
                        <Share2 size={16} />
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); toggleFolderFavorite(folder.id, !folder.isFavorite).then(refresh); }}
                        className="opacity-0 group-hover:opacity-100 text-ink-muted hover:text-brand-500"
                      >
                        <Star size={16} fill={folder.isFavorite ? "currentColor" : "none"} />
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); handleDeleteFolder(folder); }}
                        className="opacity-0 group-hover:opacity-100 text-ink-muted hover:text-red-500"
                      >
                        <Trash2 size={16} />
                      </button>
                    </>
                  )}
                </div>
              ))}

              {files.map((file) => (
                <div
                  key={file.id}
                  onDoubleClick={() => isPreviewable(file.extension) && setPreviewFile(file)}
                  className="group flex items-center gap-3 p-3 rounded-xl border border-border-light dark:border-border-dark bg-white dark:bg-surface-dark-elevated hover:shadow-sm cursor-pointer"
                >
                  <FileText className="text-ink-muted shrink-0" size={22} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-ink dark:text-ink-inverted truncate">{file.name}</p>
                    <p className="text-xs text-ink-muted">{formatBytes(file.sizeBytes)}</p>
                  </div>
                  {canModify && (
                    <button
                      onClick={(e) => { e.stopPropagation(); setShareTarget({ fileId: file.id, name: file.name, isFolder: false }); }}
                      className="opacity-0 group-hover:opacity-100 text-ink-muted hover:text-brand-500"
                    >
                      <Share2 size={16} />
                    </button>
                  )}
                  <button
                    onClick={(e) => { e.stopPropagation(); toggleFileFavorite(file.id, !file.isFavorite).then(refresh); }}
                    className="opacity-0 group-hover:opacity-100 text-ink-muted hover:text-brand-500"
                  >
                    <Star size={16} fill={file.isFavorite ? "currentColor" : "none"} />
                  </button>
                  <a
                    href={fileDownloadUrl(file.id)}
                    download={file.name}
                    onClick={(e) => e.stopPropagation()}
                    className="opacity-0 group-hover:opacity-100 text-ink-muted hover:text-ink"
                  >
                    <Download size={16} />
                  </a>
                  {canModify && (
                    <button
                      onClick={(e) => { e.stopPropagation(); handleDeleteFile(file); }}
                      className="opacity-0 group-hover:opacity-100 text-ink-muted hover:text-red-500"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

      {previewFile && <FilePreviewModal file={previewFile} onClose={() => setPreviewFile(null)} />}
      {shareTarget && (
        <ShareModal
          target={{ folderId: shareTarget.folderId, fileId: shareTarget.fileId }}
          itemName={shareTarget.name}
          isFolder={shareTarget.isFolder}
          onClose={() => setShareTarget(null)}
        />
      )}
    </div>
  );
}

function SharedByMeList({ shares, onRevoke }: { shares: ShareInfo[]; onRevoke: (id: string) => void }) {
  if (shares.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-center text-ink-muted">
        <SendHorizontal size={40} className="mb-3 opacity-40" />
        <p className="text-sm">Vous n'avez encore rien partagé.</p>
      </div>
    );
  }

  return (
    <ul className="space-y-2">
      {shares.map((share) => (
        <li key={share.id} className="flex items-center gap-3 p-3 rounded-xl border border-border-light dark:border-border-dark bg-white dark:bg-surface-dark-elevated">
          {share.folder ? <Folder className="text-brand-500" size={20} /> : <FileText className="text-ink-muted" size={20} />}
          <div className="flex-1 min-w-0">
            <p className="text-sm text-ink dark:text-ink-inverted truncate">{share.folder?.name ?? share.file?.name}</p>
            <p className="text-xs text-ink-muted">
              {share.recipients.map((r) => r.email).join(", ")} · {share.accessLevel === "VIEWER" ? "Lecteur" : share.accessLevel === "EDITOR" ? "Éditeur" : "Gestionnaire"}
            </p>
          </div>
          <button onClick={() => onRevoke(share.id)} className="text-xs text-red-500 hover:text-red-600 shrink-0">
            Révoquer
          </button>
        </li>
      ))}
    </ul>
  );
}

function SidebarItem({ icon, label, active, onClick }: { icon: React.ReactNode; label: string; active?: boolean; onClick?: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm text-left ${
        active ? "bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300" : "text-ink-muted hover:bg-surface-dark-elevated/5"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
