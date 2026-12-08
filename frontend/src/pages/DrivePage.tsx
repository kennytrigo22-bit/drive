import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Folder, FileText, Upload, FolderPlus, Star, Trash2, Download, LogOut, ShieldCheck, Share2, Users,
  SendHorizontal, Menu, X, Grid2x2, List, Pencil, Eye, FolderInput, UploadCloud, Clock, RotateCcw,
  CheckSquare, Square, XCircle,
} from "lucide-react";
import {
  listFolder, createFolder, renameFolder, renameFile, deleteFolder, deleteFile, uploadFiles,
  toggleFileFavorite, toggleFolderFavorite, getBreadcrumb, fileDownloadUrl,
  listFavorites, listRecent, listTrash, restoreFolder, restoreFile, purgeFolder, purgeFile,
} from "@/lib/drive";
import { listSharedWithMe, listSharedByMe, revokeShare } from "@/lib/share";
import { formatBytes } from "@/lib/format";
import { isPreviewable } from "@/lib/fileKind";
import { api } from "@/lib/api";
import type { FolderItem, FileItem, BreadcrumbEntry } from "@/types/drive";
import type { ShareInfo } from "@/types/share";
import { FilePreviewModal } from "@/components/preview/FilePreviewModal";
import { ShareModal } from "@/components/share/ShareModal";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { ContextMenu, type ContextMenuItem } from "@/components/ui/ContextMenu";
import { SkeletonGrid } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { usePrompt } from "@/components/ui/PromptProvider";
import type { AuthUser } from "@/types/auth";

type View = "mydrive" | "sharedWithMe" | "sharedByMe" | "favorites" | "recent" | "trash";
type SortKey = "name" | "updatedAt" | "sizeBytes";
type ViewMode = "grid" | "list";

/** Selection keys are prefixed by kind so a folder and a file can never collide. */
function folderKey(id: string): string {
  return `folder:${id}`;
}
function fileKey(id: string): string {
  return `file:${id}`;
}

export function DrivePage({
  user,
  onLogout,
  onOpenAdmin,
}: {
  user: AuthUser;
  onLogout: () => void;
  onOpenAdmin: () => void;
}) {
  const toast = useToast();
  const confirm = useConfirm();
  const prompt = usePrompt();

  const [view, setView] = useState<View>("mydrive");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [breadcrumb, setBreadcrumb] = useState<BreadcrumbEntry[]>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [sharedByMe, setSharedByMe] = useState<ShareInfo[]>([]);
  const [previewFile, setPreviewFile] = useState<FileItem | null>(null);
  const [shareTarget, setShareTarget] = useState<{ folderId?: string; fileId?: string; name: string; isFolder: boolean } | null>(null);
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [menu, setMenu] = useState<{ position: { x: number; y: number }; items: ContextMenuItem[] } | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [selectionAnchor, setSelectionAnchor] = useState<number | null>(null);
  const dragCounter = useRef(0);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      if (view === "mydrive") {
        const result = await listFolder(currentFolderId);
        setFolders(result.folders);
        setFiles(result.files);
        setBreadcrumb(currentFolderId ? await getBreadcrumb(currentFolderId) : []);
      } else if (view === "sharedWithMe") {
        const result = await listSharedWithMe();
        setFolders(result.folders);
        setFiles(result.files);
      } else if (view === "favorites") {
        const result = await listFavorites();
        setFolders(result.folders);
        setFiles(result.files);
      } else if (view === "recent") {
        setFolders([]);
        setFiles((await listRecent()).files);
      } else if (view === "trash") {
        const result = await listTrash();
        setFolders(result.folders);
        setFiles(result.files);
      } else {
        setSharedByMe(await listSharedByMe());
      }
    } finally {
      setLoading(false);
    }
  }, [view, currentFolderId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Selection never survives a view switch or folder navigation — stale keys from a
  // different listing would otherwise linger and silently apply to the wrong items.
  useEffect(() => {
    setSelectedKeys(new Set());
    setSelectionAnchor(null);
  }, [view, currentFolderId]);

  function goToMyDrive(folderId: string | null = null) {
    setView("mydrive");
    setMobileNavOpen(false);
    setCurrentFolderId(folderId);
  }

  function switchView(next: View) {
    setView(next);
    setMobileNavOpen(false);
  }

  async function handleCreateFolder() {
    const name = await prompt({ title: "Nouveau dossier", placeholder: "Nom du dossier", confirmLabel: "Créer" });
    if (!name) return;
    try {
      await createFolder(name, currentFolderId);
      toast.success(`Dossier « ${name} » créé.`);
      refresh();
    } catch {
      toast.error("Impossible de créer ce dossier.");
    }
  }

  async function handleUpload(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setUploadPercent(0);
    try {
      const result = await uploadFiles({ folderId: currentFolderId, fileList, onProgress: setUploadPercent });
      if (result.uploaded.length > 0) toast.success(`${result.uploaded.length} élément(s) importé(s).`);
      if (result.errors.length > 0) {
        toast.error(result.errors.map((e) => `${e.fileName} : ${e.message}`).join(" · "));
      }
    } catch {
      toast.error("L'import a échoué.");
    } finally {
      setUploadPercent(null);
      refresh();
    }
  }

  async function handleRenameFolder(folder: FolderItem) {
    const name = await prompt({ title: "Renommer le dossier", defaultValue: folder.name, confirmLabel: "Renommer" });
    if (!name || name === folder.name) return;
    await renameFolder(folder.id, name);
    refresh();
  }

  async function handleRenameFile(file: FileItem) {
    const name = await prompt({ title: "Renommer le fichier", defaultValue: file.name, confirmLabel: "Renommer" });
    if (!name || name === file.name) return;
    await renameFile(file.id, name);
    refresh();
  }

  async function handleDeleteFolder(folder: FolderItem) {
    const ok = await confirm({
      title: `Déplacer « ${folder.name} » vers la corbeille ?`,
      description: "Vous pourrez le restaurer depuis la corbeille.",
      confirmLabel: "Déplacer",
      danger: true,
    });
    if (!ok) return;
    await deleteFolder(folder.id);
    toast.success("Dossier déplacé vers la corbeille.");
    refresh();
  }

  async function handleDeleteFile(file: FileItem) {
    const ok = await confirm({
      title: `Déplacer « ${file.name} » vers la corbeille ?`,
      description: "Vous pourrez le restaurer depuis la corbeille.",
      confirmLabel: "Déplacer",
      danger: true,
    });
    if (!ok) return;
    await deleteFile(file.id);
    toast.success("Fichier déplacé vers la corbeille.");
    refresh();
  }

  async function handlePurgeFolder(folder: FolderItem) {
    const ok = await confirm({
      title: `Supprimer définitivement « ${folder.name} » ?`,
      description: "Cette action est irréversible : le dossier et tout son contenu seront perdus.",
      confirmLabel: "Supprimer définitivement",
      danger: true,
    });
    if (!ok) return;
    await purgeFolder(folder.id);
    toast.success("Dossier supprimé définitivement.");
    refresh();
  }

  async function handlePurgeFile(file: FileItem) {
    const ok = await confirm({
      title: `Supprimer définitivement « ${file.name} » ?`,
      description: "Cette action est irréversible.",
      confirmLabel: "Supprimer définitivement",
      danger: true,
    });
    if (!ok) return;
    await purgeFile(file.id);
    toast.success("Fichier supprimé définitivement.");
    refresh();
  }

  async function handleLogout() {
    await api.post("/auth/logout");
    onLogout();
  }

  const canModify = view === "mydrive";
  const isTrashView = view === "trash";

  const sortedFolders = [...folders].sort((a, b) => a.name.localeCompare(b.name));
  const sortedFiles = [...files].sort((a, b) => {
    if (sortKey === "name") return a.name.localeCompare(b.name);
    if (sortKey === "sizeBytes") return Number(b.sizeBytes) - Number(a.sizeBytes);
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
  // Mirrors render order (folders first, then files) so shift-click range selection
  // selects exactly what visually sits between the anchor and the clicked item.
  const selectableKeys = [...sortedFolders.map((f) => folderKey(f.id)), ...sortedFiles.map((f) => fileKey(f.id))];

  function toggleSelection(key: string, index: number, e: React.MouseEvent) {
    if (e.shiftKey && selectionAnchor !== null) {
      const [start, end] = selectionAnchor < index ? [selectionAnchor, index] : [index, selectionAnchor];
      setSelectedKeys(new Set(selectableKeys.slice(start, end + 1)));
    } else if (e.ctrlKey || e.metaKey) {
      setSelectedKeys((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
      setSelectionAnchor(index);
    } else {
      setSelectedKeys(new Set([key]));
      setSelectionAnchor(index);
    }
  }

  function clearSelection() {
    setSelectedKeys(new Set());
    setSelectionAnchor(null);
  }

  const selectedFolderIds = sortedFolders
    .filter((f) => selectedKeys.has(folderKey(f.id)))
    .map((f) => f.id);
  const selectedFileIds = sortedFiles
    .filter((f) => selectedKeys.has(fileKey(f.id)))
    .map((f) => f.id);

  async function handleBulkDelete() {
    const count = selectedFolderIds.length + selectedFileIds.length;
    const ok = await confirm({
      title: `Déplacer ${count} élément(s) vers la corbeille ?`,
      description: "Vous pourrez les restaurer depuis la corbeille.",
      confirmLabel: "Déplacer",
      danger: true,
    });
    if (!ok) return;
    await Promise.all([
      ...selectedFolderIds.map((id) => deleteFolder(id)),
      ...selectedFileIds.map((id) => deleteFile(id)),
    ]);
    toast.success(`${count} élément(s) déplacé(s) vers la corbeille.`);
    clearSelection();
    refresh();
  }

  async function handleBulkRestore() {
    const count = selectedFolderIds.length + selectedFileIds.length;
    await Promise.all([
      ...selectedFolderIds.map((id) => restoreFolder(id)),
      ...selectedFileIds.map((id) => restoreFile(id)),
    ]);
    toast.success(`${count} élément(s) restauré(s).`);
    clearSelection();
    refresh();
  }

  async function handleBulkPurge() {
    const count = selectedFolderIds.length + selectedFileIds.length;
    const ok = await confirm({
      title: `Supprimer définitivement ${count} élément(s) ?`,
      description: "Cette action est irréversible.",
      confirmLabel: "Supprimer définitivement",
      danger: true,
    });
    if (!ok) return;
    await Promise.all([
      ...selectedFolderIds.map((id) => purgeFolder(id)),
      ...selectedFileIds.map((id) => purgeFile(id)),
    ]);
    toast.success(`${count} élément(s) supprimé(s) définitivement.`);
    clearSelection();
    refresh();
  }

  async function handleBulkUnfavorite() {
    const count = selectedFolderIds.length + selectedFileIds.length;
    await Promise.all([
      ...selectedFolderIds.map((id) => toggleFolderFavorite(id, false)),
      ...selectedFileIds.map((id) => toggleFileFavorite(id, false)),
    ]);
    toast.success(`${count} élément(s) retiré(s) des favoris.`);
    clearSelection();
    refresh();
  }

  function handleBulkDownload() {
    for (const fileId of selectedFileIds) {
      const file = sortedFiles.find((f) => f.id === fileId);
      if (!file) continue;
      const a = document.createElement("a");
      a.href = fileDownloadUrl(file.id);
      a.download = file.name;
      a.click();
    }
  }

  function openFolderContextMenu(e: React.MouseEvent, folder: FolderItem) {
    e.preventDefault();
    e.stopPropagation();

    if (isTrashView) {
      setMenu({
        position: { x: e.clientX, y: e.clientY },
        items: [
          { label: "Restaurer", icon: <RotateCcw size={15} />, onSelect: () => restoreFolder(folder.id).then(() => { toast.success("Dossier restauré."); refresh(); }) },
          { label: "Supprimer définitivement", icon: <Trash2 size={15} />, danger: true, onSelect: () => handlePurgeFolder(folder) },
        ],
      });
      return;
    }

    const items: ContextMenuItem[] = [
      { label: "Ouvrir", icon: <Folder size={15} />, onSelect: () => goToMyDrive(folder.id) },
    ];
    if (canModify) {
      items.push(
        { label: "Partager", icon: <Share2 size={15} />, onSelect: () => setShareTarget({ folderId: folder.id, name: folder.name, isFolder: true }) },
        { label: "Renommer", icon: <Pencil size={15} />, onSelect: () => handleRenameFolder(folder) }
      );
    }
    items.push({ label: folder.isFavorite ? "Retirer des favoris" : "Ajouter aux favoris", icon: <Star size={15} />, onSelect: () => toggleFolderFavorite(folder.id, !folder.isFavorite).then(refresh) });
    if (canModify) {
      items.push({ label: "Supprimer", icon: <Trash2 size={15} />, danger: true, onSelect: () => handleDeleteFolder(folder) });
    }
    setMenu({ position: { x: e.clientX, y: e.clientY }, items });
  }

  function openFileContextMenu(e: React.MouseEvent, file: FileItem) {
    e.preventDefault();
    e.stopPropagation();

    if (isTrashView) {
      setMenu({
        position: { x: e.clientX, y: e.clientY },
        items: [
          { label: "Restaurer", icon: <RotateCcw size={15} />, onSelect: () => restoreFile(file.id).then(() => { toast.success("Fichier restauré."); refresh(); }) },
          { label: "Supprimer définitivement", icon: <Trash2 size={15} />, danger: true, onSelect: () => handlePurgeFile(file) },
        ],
      });
      return;
    }

    const items: ContextMenuItem[] = [];
    if (isPreviewable(file.extension)) {
      items.push({ label: "Prévisualiser", icon: <Eye size={15} />, onSelect: () => setPreviewFile(file) });
    }
    items.push({
      label: "Télécharger",
      icon: <Download size={15} />,
      onSelect: () => {
        const a = document.createElement("a");
        a.href = fileDownloadUrl(file.id);
        a.download = file.name;
        a.click();
      },
    });
    if (canModify) {
      items.push(
        { label: "Partager", icon: <Share2 size={15} />, onSelect: () => setShareTarget({ fileId: file.id, name: file.name, isFolder: false }) },
        { label: "Renommer", icon: <Pencil size={15} />, onSelect: () => handleRenameFile(file) }
      );
    }
    items.push({ label: file.isFavorite ? "Retirer des favoris" : "Ajouter aux favoris", icon: <Star size={15} />, onSelect: () => toggleFileFavorite(file.id, !file.isFavorite).then(refresh) });
    if (canModify) {
      items.push({ label: "Supprimer", icon: <Trash2 size={15} />, danger: true, onSelect: () => handleDeleteFile(file) });
    }
    setMenu({ position: { x: e.clientX, y: e.clientY }, items });
  }

  function handleDragEnter(e: React.DragEvent) {
    e.preventDefault();
    if (!canModify) return;
    dragCounter.current += 1;
    setIsDraggingOver(true);
  }

  function handleDragLeave(e: React.DragEvent) {
    e.preventDefault();
    dragCounter.current -= 1;
    if (dragCounter.current <= 0) setIsDraggingOver(false);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    dragCounter.current = 0;
    setIsDraggingOver(false);
    if (!canModify) return;
    if (e.dataTransfer.files.length > 0) handleUpload(e.dataTransfer.files);
  }

  return (
    <div
      className="min-h-screen bg-surface dark:bg-surface-dark flex relative"
      onDragEnter={handleDragEnter}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <AnimatePresence>
        {isDraggingOver && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-30 bg-brand-500/10 border-4 border-dashed border-brand-500 m-3 rounded-2xl flex items-center justify-center pointer-events-none"
          >
            <div className="flex flex-col items-center gap-2 text-brand-700 dark:text-brand-300">
              <UploadCloud size={40} />
              <p className="text-sm font-medium">Déposez pour importer dans ce dossier</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile top bar */}
      <div className="md:hidden fixed top-0 inset-x-0 z-20 flex items-center gap-3 px-4 py-3 bg-white dark:bg-surface-dark-elevated border-b border-border-light dark:border-border-dark">
        <button onClick={() => setMobileNavOpen(true)} className="text-ink-muted">
          <Menu size={20} />
        </button>
        <span className="font-semibold text-sm text-ink dark:text-ink-inverted">EQUILIBRE DRIVE</span>
      </div>

      <Sidebar
        user={user}
        view={view}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        onGoDrive={() => goToMyDrive(null)}
        onSwitchView={switchView}
        onOpenAdmin={onOpenAdmin}
        onLogout={handleLogout}
      />

      <main className="flex-1 flex flex-col pt-14 md:pt-0 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 md:px-6 py-4 border-b border-border-light dark:border-border-dark">
          {view === "mydrive" ? (
            <nav className="flex items-center gap-1 text-sm text-ink-muted min-w-0 overflow-x-auto">
              <button onClick={() => goToMyDrive(null)} className="hover:text-ink dark:hover:text-ink-inverted shrink-0">
                Mon Drive
              </button>
              {breadcrumb.map((entry) => (
                <span key={entry.id} className="flex items-center gap-1 shrink-0">
                  <span>/</span>
                  <button onClick={() => goToMyDrive(entry.id)} className="hover:text-ink dark:hover:text-ink-inverted">
                    {entry.name}
                  </button>
                </span>
              ))}
            </nav>
          ) : (
            <h1 className="text-sm font-medium text-ink dark:text-ink-inverted">
              {view === "sharedWithMe" && "Partagés avec moi"}
              {view === "sharedByMe" && "Partagés par moi"}
              {view === "favorites" && "Favoris"}
              {view === "recent" && "Récents"}
              {view === "trash" && "Corbeille"}
            </h1>
          )}

          <div className="flex items-center gap-2">
            {view !== "sharedByMe" && (
              <>
                <select
                  value={sortKey}
                  onChange={(e) => setSortKey(e.target.value as SortKey)}
                  className="text-sm rounded-lg border border-border-light dark:border-border-dark bg-transparent px-2 py-1.5"
                >
                  <option value="name">Nom</option>
                  <option value="updatedAt">Date de modification</option>
                  <option value="sizeBytes">Taille</option>
                </select>
                <div className="flex items-center rounded-lg border border-border-light dark:border-border-dark overflow-hidden">
                  <button onClick={() => setViewMode("grid")} className={`p-1.5 ${viewMode === "grid" ? "bg-brand-50 text-brand-600 dark:bg-brand-500/10" : "text-ink-muted"}`}>
                    <Grid2x2 size={15} />
                  </button>
                  <button onClick={() => setViewMode("list")} className={`p-1.5 ${viewMode === "list" ? "bg-brand-50 text-brand-600 dark:bg-brand-500/10" : "text-ink-muted"}`}>
                    <List size={15} />
                  </button>
                </div>
              </>
            )}
            {canModify && (
              <>
                <button
                  onClick={handleCreateFolder}
                  className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border border-border-light dark:border-border-dark hover:bg-white/60 dark:hover:bg-white/5"
                >
                  <FolderPlus size={16} /> <span className="hidden sm:inline">Nouveau dossier</span>
                </button>
                <label className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg bg-brand-500 text-white hover:bg-brand-600 cursor-pointer">
                  <Upload size={16} /> <span className="hidden sm:inline">Importer</span>
                  <input type="file" multiple className="hidden" onChange={(e) => handleUpload(e.target.files)} />
                </label>
                <button
                  onClick={() => folderInputRef.current?.click()}
                  title="Importer un dossier complet"
                  className="p-1.5 rounded-lg border border-border-light dark:border-border-dark text-ink-muted hover:bg-white/60"
                >
                  <FolderInput size={16} />
                </button>
                <input
                  ref={folderInputRef}
                  type="file"
                  multiple
                  // @ts-expect-error non-standard attribute, widely supported for folder picking
                  webkitdirectory=""
                  className="hidden"
                  onChange={(e) => handleUpload(e.target.files)}
                />
              </>
            )}
            <ThemeToggle />
          </div>
        </div>

        {uploadPercent !== null && (
          <div className="px-4 md:px-6 py-2">
            <div className="h-1.5 rounded-full bg-border-light overflow-hidden">
              <motion.div
                className="h-full bg-brand-accent"
                initial={{ width: 0 }}
                animate={{ width: `${uploadPercent}%` }}
                transition={{ ease: "easeOut" }}
              />
            </div>
          </div>
        )}

        {selectedKeys.size > 0 && (
          <div className="flex items-center gap-3 px-4 md:px-6 py-2 bg-brand-50 dark:bg-brand-500/10 border-b border-border-light dark:border-border-dark">
            <span className="text-sm text-brand-700 dark:text-brand-300 font-medium">
              {selectedKeys.size} sélectionné{selectedKeys.size > 1 ? "s" : ""}
            </span>
            <div className="flex items-center gap-1.5">
              {isTrashView ? (
                <>
                  <ToolbarButton icon={<RotateCcw size={14} />} label="Restaurer" onClick={handleBulkRestore} />
                  <ToolbarButton icon={<Trash2 size={14} />} label="Supprimer définitivement" danger onClick={handleBulkPurge} />
                </>
              ) : (
                <>
                  {selectedFileIds.length > 0 && (
                    <ToolbarButton icon={<Download size={14} />} label="Télécharger" onClick={handleBulkDownload} />
                  )}
                  {view === "favorites" && (
                    <ToolbarButton icon={<Star size={14} />} label="Retirer des favoris" onClick={handleBulkUnfavorite} />
                  )}
                  {canModify && (
                    <ToolbarButton icon={<Trash2 size={14} />} label="Supprimer" danger onClick={handleBulkDelete} />
                  )}
                </>
              )}
            </div>
            <button onClick={clearSelection} className="ml-auto flex items-center gap-1 text-xs text-ink-muted hover:text-ink dark:hover:text-ink-inverted">
              <XCircle size={14} /> Désélectionner
            </button>
          </div>
        )}

        <div className="flex-1 overflow-auto p-4 md:p-6">
          {loading ? (
            <SkeletonGrid />
          ) : view === "sharedByMe" ? (
            <SharedByMeList shares={sharedByMe} onRevoke={(id) => revokeShare(id).then(refresh)} />
          ) : sortedFolders.length === 0 && sortedFiles.length === 0 ? (
            <EmptyState view={view} />
          ) : viewMode === "grid" ? (
            <motion.div layout className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {sortedFolders.map((folder, i) => (
                <GridFolderCard
                  key={folder.id}
                  folder={folder}
                  index={i}
                  canModify={canModify}
                  readOnly={isTrashView}
                  selected={selectedKeys.has(folderKey(folder.id))}
                  onSelect={(e) => toggleSelection(folderKey(folder.id), i, e)}
                  onOpen={() => !isTrashView && goToMyDrive(folder.id)}
                  onContextMenu={(e) => openFolderContextMenu(e, folder)}
                  onToggleFavorite={() => toggleFolderFavorite(folder.id, !folder.isFavorite).then(refresh)}
                  onShare={() => setShareTarget({ folderId: folder.id, name: folder.name, isFolder: true })}
                  onDelete={() => handleDeleteFolder(folder)}
                />
              ))}
              {sortedFiles.map((file, i) => (
                <GridFileCard
                  key={file.id}
                  file={file}
                  index={sortedFolders.length + i}
                  canModify={canModify}
                  readOnly={isTrashView}
                  selected={selectedKeys.has(fileKey(file.id))}
                  onSelect={(e) => toggleSelection(fileKey(file.id), sortedFolders.length + i, e)}
                  onOpen={() => !isTrashView && isPreviewable(file.extension) && setPreviewFile(file)}
                  onContextMenu={(e) => openFileContextMenu(e, file)}
                  onToggleFavorite={() => toggleFileFavorite(file.id, !file.isFavorite).then(refresh)}
                  onShare={() => setShareTarget({ fileId: file.id, name: file.name, isFolder: false })}
                  onDelete={() => handleDeleteFile(file)}
                />
              ))}
            </motion.div>
          ) : (
            <ListView
              folders={sortedFolders}
              files={sortedFiles}
              selectedKeys={selectedKeys}
              onSelectFolder={(f, i, e) => toggleSelection(folderKey(f.id), i, e)}
              onSelectFile={(f, i, e) => toggleSelection(fileKey(f.id), sortedFolders.length + i, e)}
              onOpenFolder={(f) => !isTrashView && goToMyDrive(f.id)}
              onOpenFile={(f) => !isTrashView && isPreviewable(f.extension) && setPreviewFile(f)}
              onFolderContextMenu={openFolderContextMenu}
              onFileContextMenu={openFileContextMenu}
            />
          )}
        </div>
      </main>

      <ContextMenu position={menu?.position ?? null} items={menu?.items ?? []} onClose={() => setMenu(null)} />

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

function Sidebar({
  user, view, mobileOpen, onCloseMobile, onGoDrive, onSwitchView, onOpenAdmin, onLogout,
}: {
  user: AuthUser;
  view: View;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onGoDrive: () => void;
  onSwitchView: (v: View) => void;
  onOpenAdmin: () => void;
  onLogout: () => void;
}) {
  const content = (
    <>
      <div className="flex items-center justify-between mb-6 px-2">
        <div className="flex items-center gap-2">
          <img src="/favicon.png" className="w-7 h-7 rounded-lg" alt="" />
          <span className="font-semibold text-ink dark:text-ink-inverted text-sm">EQUILIBRE DRIVE</span>
        </div>
        <button onClick={onCloseMobile} className="md:hidden text-ink-muted">
          <X size={18} />
        </button>
      </div>
      <SidebarItem icon={<Folder size={16} />} label="Mon Drive" active={view === "mydrive"} onClick={onGoDrive} />
      <SidebarItem icon={<Clock size={16} />} label="Récents" active={view === "recent"} onClick={() => onSwitchView("recent")} />
      <SidebarItem icon={<Star size={16} />} label="Favoris" active={view === "favorites"} onClick={() => onSwitchView("favorites")} />
      <SidebarItem icon={<Users size={16} />} label="Partagés avec moi" active={view === "sharedWithMe"} onClick={() => onSwitchView("sharedWithMe")} />
      <SidebarItem icon={<SendHorizontal size={16} />} label="Partagés par moi" active={view === "sharedByMe"} onClick={() => onSwitchView("sharedByMe")} />
      <SidebarItem icon={<Trash2 size={16} />} label="Corbeille" active={view === "trash"} onClick={() => onSwitchView("trash")} />
      <div className="flex-1" />
      {user.isAdmin && <SidebarItem icon={<ShieldCheck size={16} />} label="Administration" onClick={onOpenAdmin} />}
      <div className="px-2 py-2 border-t border-border-light dark:border-border-dark text-xs text-ink-muted truncate">
        {user.email}
      </div>
      <SidebarItem icon={<LogOut size={16} />} label="Déconnexion" onClick={onLogout} />
    </>
  );

  return (
    <>
      <aside className="w-56 border-r border-border-light dark:border-border-dark p-4 hidden md:flex md:flex-col gap-1">
        {content}
      </aside>

      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="md:hidden fixed inset-0 z-30 bg-black/40"
              onClick={onCloseMobile}
            />
            <motion.aside
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ type: "tween", duration: 0.2 }}
              className="md:hidden fixed inset-y-0 left-0 z-40 w-64 bg-white dark:bg-surface-dark-elevated p-4 flex flex-col gap-1"
            >
              {content}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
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

function EmptyState({ view }: { view: View }) {
  const Icon = view === "favorites" ? Star : view === "recent" ? Clock : view === "trash" ? Trash2 : Folder;
  const message =
    view === "sharedWithMe" ? "Rien n'a encore été partagé avec vous."
    : view === "favorites" ? "Aucun favori pour l'instant. Ajoutez-en depuis Mon Drive."
    : view === "recent" ? "Aucune activité récente sur vos fichiers."
    : view === "trash" ? "La corbeille est vide."
    : "Ce dossier est vide. Importez un fichier ou créez un sous-dossier.";

  return (
    <div className="flex flex-col items-center justify-center h-64 text-center text-ink-muted">
      <Icon size={40} className="mb-3 opacity-40" />
      <p className="text-sm">{message}</p>
    </div>
  );
}

function ToolbarButton({ icon, label, onClick, danger }: { icon: React.ReactNode; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg border ${
        danger
          ? "border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-500/10"
          : "border-border-light dark:border-border-dark text-ink-muted hover:bg-white dark:hover:bg-white/5"
      }`}
    >
      {icon} {label}
    </button>
  );
}

const cardMotion = {
  initial: { opacity: 0, y: 8 },
  animate: (i: number) => ({ opacity: 1, y: 0, transition: { delay: Math.min(i * 0.02, 0.3) } }),
};

function GridFolderCard({ folder, index, canModify, readOnly, selected, onSelect, onOpen, onContextMenu, onToggleFavorite, onShare, onDelete }: {
  folder: FolderItem; index: number; canModify: boolean; readOnly?: boolean; selected: boolean; onSelect: (e: React.MouseEvent) => void;
  onOpen: () => void; onContextMenu: (e: React.MouseEvent) => void;
  onToggleFavorite: () => void; onShare: () => void; onDelete: () => void;
}) {
  return (
    <motion.div
      layout
      variants={cardMotion}
      initial="initial"
      animate="animate"
      custom={index}
      onClick={onSelect}
      onDoubleClick={onOpen}
      onContextMenu={onContextMenu}
      className={`group flex items-center gap-3 p-3 rounded-xl border bg-white dark:bg-surface-dark-elevated hover:shadow-sm cursor-pointer ${
        selected ? "border-brand-500 ring-1 ring-brand-500" : "border-border-light dark:border-border-dark"
      }`}
    >
      <SelectionCheckbox selected={selected} />
      <Folder className="text-brand-500 shrink-0" size={22} />
      <span className="text-sm text-ink dark:text-ink-inverted truncate flex-1">{folder.name}</span>
      {canModify && !readOnly && (
        <button onClick={(e) => { e.stopPropagation(); onShare(); }} className="opacity-0 group-hover:opacity-100 text-ink-muted hover:text-brand-500">
          <Share2 size={16} />
        </button>
      )}
      {!readOnly && (
        <button onClick={(e) => { e.stopPropagation(); onToggleFavorite(); }} className="opacity-0 group-hover:opacity-100 text-ink-muted hover:text-brand-500">
          <Star size={16} fill={folder.isFavorite ? "currentColor" : "none"} />
        </button>
      )}
      {canModify && (
        <button onClick={(e) => { e.stopPropagation(); onDelete(); }} className="opacity-0 group-hover:opacity-100 text-ink-muted hover:text-red-500">
          <Trash2 size={16} />
        </button>
      )}
    </motion.div>
  );
}

function GridFileCard({ file, index, canModify, readOnly, selected, onSelect, onOpen, onContextMenu, onToggleFavorite, onShare, onDelete }: {
  file: FileItem; index: number; canModify: boolean; readOnly?: boolean; selected: boolean; onSelect: (e: React.MouseEvent) => void;
  onOpen: () => void; onContextMenu: (e: React.MouseEvent) => void;
  onToggleFavorite: () => void; onShare: () => void; onDelete: () => void;
}) {
  return (
    <motion.div
      layout
      variants={cardMotion}
      initial="initial"
      animate="animate"
      custom={index}
      onClick={onSelect}
      onDoubleClick={onOpen}
      onContextMenu={onContextMenu}
      className={`group flex items-center gap-3 p-3 rounded-xl border bg-white dark:bg-surface-dark-elevated hover:shadow-sm cursor-pointer ${
        selected ? "border-brand-500 ring-1 ring-brand-500" : "border-border-light dark:border-border-dark"
      }`}
    >
      <SelectionCheckbox selected={selected} />
      <FileText className="text-ink-muted shrink-0" size={22} />
      <div className="flex-1 min-w-0">
        <p className="text-sm text-ink dark:text-ink-inverted truncate">{file.name}</p>
        <p className="text-xs text-ink-muted">{formatBytes(file.sizeBytes)}</p>
      </div>
      {canModify && !readOnly && (
        <button onClick={(e) => { e.stopPropagation(); onShare(); }} className="opacity-0 group-hover:opacity-100 text-ink-muted hover:text-brand-500">
          <Share2 size={16} />
        </button>
      )}
      {!readOnly && (
        <button onClick={(e) => { e.stopPropagation(); onToggleFavorite(); }} className="opacity-0 group-hover:opacity-100 text-ink-muted hover:text-brand-500">
          <Star size={16} fill={file.isFavorite ? "currentColor" : "none"} />
        </button>
      )}
      {!readOnly && (
        <a href={fileDownloadUrl(file.id)} download={file.name} onClick={(e) => e.stopPropagation()} className="opacity-0 group-hover:opacity-100 text-ink-muted hover:text-ink">
          <Download size={16} />
        </a>
      )}
      {canModify && (
        <button onClick={(e) => { e.stopPropagation(); onDelete(); }} className="opacity-0 group-hover:opacity-100 text-ink-muted hover:text-red-500">
          <Trash2 size={16} />
        </button>
      )}
    </motion.div>
  );
}

function SelectionCheckbox({ selected }: { selected: boolean }) {
  return (
    <span className={`shrink-0 ${selected ? "text-brand-500" : "text-ink-muted/40 opacity-0 group-hover:opacity-100"}`}>
      {selected ? <CheckSquare size={16} /> : <Square size={16} />}
    </span>
  );
}

function ListView({ folders, files, selectedKeys, onSelectFolder, onSelectFile, onOpenFolder, onOpenFile, onFolderContextMenu, onFileContextMenu }: {
  folders: FolderItem[]; files: FileItem[];
  selectedKeys: Set<string>;
  onSelectFolder: (f: FolderItem, i: number, e: React.MouseEvent) => void;
  onSelectFile: (f: FileItem, i: number, e: React.MouseEvent) => void;
  onOpenFolder: (f: FolderItem) => void; onOpenFile: (f: FileItem) => void;
  onFolderContextMenu: (e: React.MouseEvent, f: FolderItem) => void;
  onFileContextMenu: (e: React.MouseEvent, f: FileItem) => void;
}) {
  return (
    <table className="w-full text-sm">
      <thead className="text-left text-ink-muted border-b border-border-light dark:border-border-dark">
        <tr>
          <th className="py-2 font-normal">Nom</th>
          <th className="py-2 font-normal w-28">Taille</th>
          <th className="py-2 font-normal w-40">Modifié</th>
        </tr>
      </thead>
      <tbody>
        {folders.map((folder, i) => {
          const selected = selectedKeys.has(folderKey(folder.id));
          return (
            <tr
              key={folder.id}
              onClick={(e) => onSelectFolder(folder, i, e)}
              onDoubleClick={() => onOpenFolder(folder)}
              onContextMenu={(e) => onFolderContextMenu(e, folder)}
              className={`group border-b border-border-light dark:border-border-dark hover:bg-white dark:hover:bg-white/5 cursor-pointer ${selected ? "bg-brand-50 dark:bg-brand-500/10" : ""}`}
            >
              <td className="py-2 flex items-center gap-2 text-ink dark:text-ink-inverted">
                <SelectionCheckbox selected={selected} />
                <Folder size={16} className="text-brand-500" /> {folder.name}
              </td>
              <td className="py-2 text-ink-muted">—</td>
              <td className="py-2 text-ink-muted">{new Date(folder.updatedAt).toLocaleDateString("fr-FR")}</td>
            </tr>
          );
        })}
        {files.map((file, i) => {
          const selected = selectedKeys.has(fileKey(file.id));
          return (
            <tr
              key={file.id}
              onClick={(e) => onSelectFile(file, i, e)}
              onDoubleClick={() => onOpenFile(file)}
              onContextMenu={(e) => onFileContextMenu(e, file)}
              className={`group border-b border-border-light dark:border-border-dark hover:bg-white dark:hover:bg-white/5 cursor-pointer ${selected ? "bg-brand-50 dark:bg-brand-500/10" : ""}`}
            >
              <td className="py-2 flex items-center gap-2 text-ink dark:text-ink-inverted">
                <SelectionCheckbox selected={selected} />
                <FileText size={16} className="text-ink-muted" /> {file.name}
              </td>
              <td className="py-2 text-ink-muted">{formatBytes(file.sizeBytes)}</td>
              <td className="py-2 text-ink-muted">{new Date(file.updatedAt).toLocaleDateString("fr-FR")}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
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
