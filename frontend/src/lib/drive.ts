import { api } from "@/lib/api";
import type { FolderItem, FileItem, BreadcrumbEntry } from "@/types/drive";

export async function listFolder(parentId: string | null): Promise<{ folders: FolderItem[]; files: FileItem[] }> {
  const { data } = await api.get("/folders", { params: parentId ? { parentId } : {} });
  return data;
}

export async function getBreadcrumb(folderId: string): Promise<BreadcrumbEntry[]> {
  const { data } = await api.get(`/folders/${folderId}/breadcrumb`);
  return data.breadcrumb;
}

export async function createFolder(name: string, parentId: string | null): Promise<FolderItem> {
  const { data } = await api.post("/folders", { name, parentId });
  return data.folder;
}

export async function renameFolder(folderId: string, name: string): Promise<FolderItem> {
  const { data } = await api.patch(`/folders/${folderId}`, { name });
  return data.folder;
}

export async function deleteFolder(folderId: string): Promise<void> {
  await api.delete(`/folders/${folderId}`);
}

export async function renameFile(fileId: string, name: string): Promise<FileItem> {
  const { data } = await api.patch(`/files/${fileId}`, { name });
  return data.file;
}

export async function deleteFile(fileId: string): Promise<void> {
  await api.delete(`/files/${fileId}`);
}

export async function toggleFileFavorite(fileId: string, favorite: boolean): Promise<void> {
  await api.post(`/files/${fileId}/favorite`, { favorite });
}

export async function toggleFolderFavorite(folderId: string, favorite: boolean): Promise<void> {
  await api.post(`/folders/${folderId}/favorite`, { favorite });
}

export async function listFavorites(): Promise<{ folders: FolderItem[]; files: FileItem[] }> {
  const { data } = await api.get("/library/favorites");
  return data;
}

export async function listRecent(): Promise<{ files: FileItem[] }> {
  const { data } = await api.get("/library/recent");
  return data;
}

export async function listTrash(): Promise<{ folders: FolderItem[]; files: FileItem[] }> {
  const { data } = await api.get("/trash");
  return data;
}

export async function restoreFolder(folderId: string): Promise<void> {
  await api.post(`/folders/${folderId}/restore`);
}

export async function restoreFile(fileId: string): Promise<void> {
  await api.post(`/files/${fileId}/restore`);
}

export async function purgeFolder(folderId: string): Promise<void> {
  await api.delete(`/folders/${folderId}/purge`);
}

export async function purgeFile(fileId: string): Promise<void> {
  await api.delete(`/files/${fileId}/purge`);
}

export async function uploadFiles(params: {
  folderId: string | null;
  fileList: FileList;
  onProgress?: (percent: number) => void;
}): Promise<{ uploaded: FileItem[]; errors: { fileName: string; message: string }[] }> {
  const formData = new FormData();
  if (params.folderId) formData.append("folderId", params.folderId);

  Array.from(params.fileList).forEach((file) => {
    formData.append("files", file);
    // webkitRelativePath is populated by <input type="file" webkitdirectory> folder imports.
    const relativePath = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
    formData.append("relativePaths", relativePath || "");
  });

  const { data } = await api.post("/files/upload", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (event) => {
      if (params.onProgress && event.total) {
        params.onProgress(Math.round((event.loaded / event.total) * 100));
      }
    },
  });
  return data;
}

export function fileDownloadUrl(fileId: string): string {
  return `/api/files/${fileId}/download`;
}

export async function fetchFileBlob(fileId: string): Promise<Blob> {
  const { data } = await api.get(fileDownloadUrl(fileId), { responseType: "blob" });
  return data;
}
