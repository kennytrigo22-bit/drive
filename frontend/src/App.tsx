import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { LoginPage } from "@/pages/LoginPage";
import { DrivePage } from "@/pages/DrivePage";
import type { AuthUser } from "@/types/auth";

export function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    api
      .get("/auth/me")
      .then(({ data }) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setChecking(false));
  }, []);

  if (checking) return null;

  if (!user) {
    return <LoginPage onAuthenticated={setUser} />;
  }

  return <DrivePage user={user} onLogout={() => setUser(null)} />;
}
