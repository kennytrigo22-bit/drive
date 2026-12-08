export interface FolderItem {
  id: string;
  name: string;
  parentId: string | null;
  ownerId: string;
  isFavorite: boolean;
  trashedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FileItem {
  id: string;
  name: string;
  folderId: string | null;
  ownerId: string;
  mimeType: string;
  extension: string;
  sizeBytes: string;
  currentVersion: number;
  isFavorite: boolean;
  trashedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BreadcrumbEntry {
  id: string;
  name: string;
}
