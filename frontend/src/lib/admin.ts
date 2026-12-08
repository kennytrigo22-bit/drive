import { api } from "@/lib/api";

export interface AdminUser {
  id: string;
  email: string;
  displayName: string;
  type: "INTERNAL" | "EXTERNAL";
  status: "ACTIVE" | "DISABLED" | "PENDING";
  isAdmin: boolean;
  storageUsed: string;
  storageQuota: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

export async function listUsers(query?: string): Promise<AdminUser[]> {
  const { data } = await api.get("/admin/users", { params: query ? { query } : {} });
  return data.users;
}

export async function inviteUser(email: string, displayName?: string) {
  await api.post("/admin/users/invite", { email, displayName });
}

export async function setUserStatus(userId: string, status: "ACTIVE" | "DISABLED") {
  await api.patch(`/admin/users/${userId}/status`, { status });
}

export async function setUserAdmin(userId: string, isAdmin: boolean) {
  await api.patch(`/admin/users/${userId}/admin`, { isAdmin });
}

export async function setUserQuota(userId: string, quotaGb: number | null) {
  await api.patch(`/admin/users/${userId}/quota`, { quotaGb });
}

export async function getStorageOverview() {
  const { data } = await api.get("/admin/storage");
  return data as { users: AdminUser[]; totalFiles: number; totalBytes: string };
}

export async function listActiveShares() {
  const { data } = await api.get("/admin/shares");
  return data.shares;
}

export async function listActiveShareLinks() {
  const { data } = await api.get("/admin/share-links");
  return data.links;
}

export async function revokeShare(shareId: string) {
  await api.delete(`/admin/shares/${shareId}`);
}

export async function revokeShareLink(linkId: string) {
  await api.delete(`/admin/share-links/${linkId}`);
}

export async function getSettings(): Promise<Record<string, string>> {
  const { data } = await api.get("/admin/settings");
  return data.settings;
}

export async function updateSetting(key: string, value: string) {
  await api.put("/admin/settings", { key, value });
}

export async function getAuditLog(page = 1) {
  const { data } = await api.get("/admin/audit-log", { params: { page } });
  return data;
}
