export type AccessLevel = "VIEWER" | "EDITOR" | "MANAGER";

export interface ShareRecipientInfo {
  email: string;
  status: "PENDING" | "ACCEPTED" | "REVOKED";
  acceptedAt: string | null;
}

export interface ShareInfo {
  id: string;
  accessLevel: AccessLevel;
  folder: { id: string; name: string } | null;
  file: { id: string; name: string } | null;
  recipients: ShareRecipientInfo[];
  createdAt: string;
}

export interface ShareLinkInfo {
  id: string;
  accessLevel: AccessLevel;
  allowDownload: boolean;
  expiresAt: string | null;
  hasPassword: boolean;
  accessCount: number;
  lastAccessedAt: string | null;
  createdAt: string;
}
