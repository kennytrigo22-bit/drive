import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { LoginPage } from "@/pages/LoginPage";
import { DrivePage } from "@/pages/DrivePage";
import { AdminPage } from "@/pages/AdminPage";
import type { AuthUser } from "@/types/auth";

type View = "drive" | "admin";

export function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [view, setView] = useState<View>("drive");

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

  if (view === "admin" && user.isAdmin) {
    return <AdminPage onBack={() => setView("drive")} />;
  }

  return <DrivePage user={user} onLogout={() => setUser(null)} onOpenAdmin={() => setView("admin")} />;
}
