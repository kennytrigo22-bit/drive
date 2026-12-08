import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { LoginPage } from "@/pages/LoginPage";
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

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface dark:bg-surface-dark">
      <div className="text-center">
        <p className="text-ink dark:text-ink-inverted">Bonjour {user.displayName}</p>
        <p className="text-sm text-ink-muted mt-1">Le tableau de bord ÉQUILIBRE DRIVE arrive dans la prochaine phase.</p>
      </div>
    </div>
  );
}
