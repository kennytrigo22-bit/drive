import { api } from "@/lib/api";
import type { AccessLevel, ShareInfo, ShareLinkInfo } from "@/types/share";

export interface ShareTarget {
  folderId?: string;
  fileId?: string;
}

export async function createShare(params: ShareTarget & { accessLevel: AccessLevel; recipientEmails: string[]; message?: string }) {
  await api.post("/shares", params);
}

export async function revokeShare(shareId: string) {
  await api.delete(`/shares/${shareId}`);
}

export async function listSharedByMe(): Promise<ShareInfo[]> {
  const { data } = await api.get("/shares/shared-by-me");
  return data.shares;
}

export async function listSharedWithMe() {
  const { data } = await api.get("/shares/shared-with-me");
  return data as { folders: any[]; files: any[] };
}

export async function createShareLink(
  params: ShareTarget & { accessLevel: AccessLevel; allowDownload: boolean; expiresAt?: string; password?: string }
): Promise<{ link: ShareLinkInfo; url: string }> {
  const { data } = await api.post("/shares/links", params);
  return data;
}

export async function listShareLinks(target: ShareTarget): Promise<ShareLinkInfo[]> {
  const { data } = await api.get("/shares/links", { params: target });
  return data.links;
}

export async function revokeShareLink(linkId: string) {
  await api.delete(`/shares/links/${linkId}`);
}

export async function setFolderPassword(folderId: string, password: string) {
  await api.post(`/folders/${folderId}/password`, { password });
}

export async function removeFolderPassword(folderId: string) {
  await api.delete(`/folders/${folderId}/password`);
}
