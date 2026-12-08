import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { LoginPage } from "@/pages/LoginPage";
import { DrivePage } from "@/pages/DrivePage";
import { AdminPage } from "@/pages/AdminPage";
import { PublicSharePage } from "@/pages/PublicSharePage";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { ConfirmProvider } from "@/components/ui/ConfirmProvider";
import { PromptProvider } from "@/components/ui/PromptProvider";
import type { AuthUser } from "@/types/auth";

type View = "drive" | "admin";

// A link shared "with anyone who has it" (/s/:token) needs no login at all —
// checked before the authenticated app below ever mounts.
const publicShareMatch = window.location.pathname.match(/^\/s\/([^/]+)/);

function AppShell() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [view, setView] = useState<View>("drive");

  useEffect(() => {
    if (publicShareMatch) {
      setChecking(false);
      return;
    }
    api
      .get("/auth/me")
      .then(({ data }) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setChecking(false));
  }, []);

  if (checking) return null;

  if (publicShareMatch) {
    return <PublicSharePage token={publicShareMatch[1]!} />;
  }

  if (!user) {
    return <LoginPage onAuthenticated={setUser} />;
  }

  if (view === "admin" && user.isAdmin) {
    return <AdminPage onBack={() => setView("drive")} />;
  }

  return <DrivePage user={user} onLogout={() => setUser(null)} onOpenAdmin={() => setView("admin")} />;
}

export function App() {
  return (
    <ToastProvider>
      <ConfirmProvider>
        <PromptProvider>
          <AppShell />
        </PromptProvider>
      </ConfirmProvider>
    </ToastProvider>
  );
}
