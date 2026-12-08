export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  type: "INTERNAL" | "EXTERNAL";
  isAdmin: boolean;
}
