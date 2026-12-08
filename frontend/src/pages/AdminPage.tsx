import { useEffect, useState } from "react";
import { ArrowLeft, ShieldCheck, Ban, UserPlus } from "lucide-react";
import * as admin from "@/lib/admin";
import { formatBytes } from "@/lib/format";
import { useToast } from "@/components/ui/ToastProvider";
import { usePrompt } from "@/components/ui/PromptProvider";

type Tab = "users" | "storage" | "settings" | "audit";

export function AdminPage({ onBack }: { onBack: () => void }) {
  const [tab, setTab] = useState<Tab>("users");

  return (
    <div className="min-h-screen bg-surface dark:bg-surface-dark">
      <header className="flex items-center gap-3 px-6 py-4 border-b border-border-light dark:border-border-dark">
        <button onClick={onBack} className="p-1.5 rounded hover:bg-white/50 text-ink-muted">
          <ArrowLeft size={18} />
        </button>
        <h1 className="font-semibold text-ink dark:text-ink-inverted">Administration</h1>
        <nav className="flex gap-1 ml-6">
          {([
            ["users", "Utilisateurs"],
            ["storage", "Stockage & partages"],
            ["settings", "Paramètres"],
            ["audit", "Journal d'audit"],
          ] as [Tab, string][]).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`px-3 py-1.5 text-sm rounded-lg ${
                tab === key ? "bg-brand-500 text-white" : "text-ink-muted hover:bg-white/60"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      <div className="p-6 max-w-5xl mx-auto">
        {tab === "users" && <UsersTab />}
        {tab === "storage" && <StorageTab />}
        {tab === "settings" && <SettingsTab />}
        {tab === "audit" && <AuditTab />}
      </div>
    </div>
  );
}

function UsersTab() {
  const [users, setUsers] = useState<admin.AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const toast = useToast();
  const prompt = usePrompt();

  async function refresh() {
    setLoading(true);
    setUsers(await admin.listUsers());
    setLoading(false);
  }

  useEffect(() => {
    refresh();
  }, []);

  async function handleInvite() {
    const email = await prompt({
      title: "Inviter un utilisateur interne",
      placeholder: "prenom.nom@equilibregroupe.com",
      confirmLabel: "Inviter",
    });
    if (!email) return;
    try {
      await admin.inviteUser(email);
      toast.success(`Invitation envoyée à ${email}.`);
      refresh();
    } catch {
      toast.error("Impossible d'inviter cet utilisateur.");
    }
  }

  return (
    <div>
      <div className="flex justify-end mb-4">
        <button
          onClick={handleInvite}
          className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg bg-brand-500 text-white hover:bg-brand-600"
        >
          <UserPlus size={16} /> Inviter un collaborateur
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-ink-muted">Chargement…</p>
      ) : (
        <table className="w-full text-sm bg-white dark:bg-surface-dark-elevated rounded-xl overflow-hidden border border-border-light dark:border-border-dark">
          <thead className="text-left text-ink-muted bg-surface">
            <tr>
              <th className="px-4 py-2">Utilisateur</th>
              <th className="px-4 py-2">Type</th>
              <th className="px-4 py-2">Statut</th>
              <th className="px-4 py-2">Stockage</th>
              <th className="px-4 py-2">Dernière connexion</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t border-border-light dark:border-border-dark">
                <td className="px-4 py-2">
                  <div className="text-ink dark:text-ink-inverted">{u.displayName}</div>
                  <div className="text-xs text-ink-muted">{u.email}</div>
                </td>
                <td className="px-4 py-2 text-ink-muted">{u.type === "INTERNAL" ? "Interne" : "Externe"}</td>
                <td className="px-4 py-2">
                  <span className={u.status === "ACTIVE" ? "text-brand-600" : "text-red-500"}>
                    {u.status === "ACTIVE" ? "Actif" : "Désactivé"}
                  </span>
                  {u.isAdmin && <ShieldCheck size={14} className="inline ml-1 text-brand-500" />}
                </td>
                <td className="px-4 py-2 text-ink-muted">
                  {formatBytes(u.storageUsed)} {u.storageQuota ? `/ ${formatBytes(u.storageQuota)}` : ""}
                </td>
                <td className="px-4 py-2 text-ink-muted">
                  {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString("fr-FR") : "—"}
                </td>
                <td className="px-4 py-2 text-right space-x-2">
                  <button
                    onClick={() => admin.setUserAdmin(u.id, !u.isAdmin).then(refresh)}
                    className="text-xs text-ink-muted hover:text-brand-600"
                  >
                    {u.isAdmin ? "Retirer admin" : "Nommer admin"}
                  </button>
                  <button
                    onClick={() => admin.setUserStatus(u.id, u.status === "ACTIVE" ? "DISABLED" : "ACTIVE").then(refresh)}
                    className="text-xs text-ink-muted hover:text-red-600 inline-flex items-center gap-1"
                  >
                    <Ban size={12} />
                    {u.status === "ACTIVE" ? "Désactiver" : "Réactiver"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function StorageTab() {
  const [overview, setOverview] = useState<{ users: admin.AdminUser[]; totalFiles: number; totalBytes: string } | null>(null);
  const [shares, setShares] = useState<any[]>([]);
  const [links, setLinks] = useState<any[]>([]);

  useEffect(() => {
    admin.getStorageOverview().then(setOverview);
    admin.listActiveShares().then(setShares);
    admin.listActiveShareLinks().then(setLinks);
  }, []);

  return (
    <div className="space-y-8">
      {overview && (
        <div className="flex gap-6">
          <StatCard label="Fichiers stockés" value={overview.totalFiles.toString()} />
          <StatCard label="Espace utilisé" value={formatBytes(overview.totalBytes)} />
          <StatCard label="Utilisateurs" value={overview.users.length.toString()} />
        </div>
      )}

      <section>
        <h2 className="text-sm font-semibold text-ink dark:text-ink-inverted mb-2">Partages actifs</h2>
        <SimpleList
          items={shares}
          empty="Aucun partage actif."
          render={(s) => (
            <>
              <span className="flex-1">{s.folder?.name ?? s.file?.name} — {s.recipients.map((r: any) => r.email).join(", ")}</span>
              <button onClick={() => admin.revokeShare(s.id).then(() => setShares((cur) => cur.filter((x) => x.id !== s.id)))} className="text-xs text-red-500">
                Révoquer
              </button>
            </>
          )}
        />
      </section>

      <section>
        <h2 className="text-sm font-semibold text-ink dark:text-ink-inverted mb-2">Liens publics actifs</h2>
        <SimpleList
          items={links}
          empty="Aucun lien actif."
          render={(l) => (
            <>
              <span className="flex-1">{l.folder?.name ?? l.file?.name} — {l.accessCount} accès{l.hasPassword ? " — protégé" : ""}</span>
              <button onClick={() => admin.revokeShareLink(l.id).then(() => setLinks((cur) => cur.filter((x) => x.id !== l.id)))} className="text-xs text-red-500">
                Révoquer
              </button>
            </>
          )}
        />
      </section>
    </div>
  );
}

function SettingsTab() {
  const [settings, setSettings] = useState<Record<string, string>>({});

  useEffect(() => {
    admin.getSettings().then(setSettings);
  }, []);

  const fields: { key: string; label: string; type: string }[] = [
    { key: "otp_ttl_minutes", label: "Durée de validité du code OTP (minutes)", type: "number" },
    { key: "session_max_duration_hours", label: "Durée maximale de session (heures)", type: "number" },
    { key: "max_upload_size_mb", label: "Taille maximale d'un fichier importé (Mo)", type: "number" },
    { key: "internal_email_domain", label: "Domaine e-mail interne autorisé", type: "text" },
  ];

  async function handleSave(key: string, value: string) {
    await admin.updateSetting(key, value);
    setSettings((s) => ({ ...s, [key]: value }));
  }

  return (
    <div className="max-w-md space-y-5">
      {fields.map((field) => (
        <div key={field.key}>
          <label className="text-sm text-ink-muted">{field.label}</label>
          <input
            type={field.type}
            defaultValue={settings[field.key] ?? ""}
            onBlur={(e) => handleSave(field.key, e.target.value)}
            className="mt-1 w-full rounded-lg border border-border-light dark:border-border-dark bg-white dark:bg-surface-dark-elevated px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>
      ))}
      <p className="text-xs text-ink-muted">Les modifications sont enregistrées automatiquement à la perte du focus.</p>
    </div>
  );
}

function AuditTab() {
  const [entries, setEntries] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    admin.getAuditLog(page).then((data) => {
      setEntries(data.entries);
      setTotal(data.total);
    });
  }, [page]);

  return (
    <div>
      <table className="w-full text-sm bg-white dark:bg-surface-dark-elevated rounded-xl overflow-hidden border border-border-light dark:border-border-dark">
        <thead className="text-left text-ink-muted bg-surface">
          <tr>
            <th className="px-4 py-2">Date</th>
            <th className="px-4 py-2">Utilisateur</th>
            <th className="px-4 py-2">Action</th>
            <th className="px-4 py-2">IP</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.id} className="border-t border-border-light dark:border-border-dark">
              <td className="px-4 py-2 text-ink-muted">{new Date(entry.createdAt).toLocaleString("fr-FR")}</td>
              <td className="px-4 py-2 text-ink-muted">{entry.user?.email ?? "—"}</td>
              <td className="px-4 py-2 text-ink dark:text-ink-inverted">{entry.action}</td>
              <td className="px-4 py-2 text-ink-muted">{entry.ipAddress ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex items-center justify-between mt-3 text-sm text-ink-muted">
        <span>{total} entrée(s)</span>
        <div className="flex gap-2">
          <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="disabled:opacity-40">
            Précédent
          </button>
          <button disabled={page * 50 >= total} onClick={() => setPage((p) => p + 1)} className="disabled:opacity-40">
            Suivant
          </button>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white dark:bg-surface-dark-elevated border border-border-light dark:border-border-dark rounded-xl px-5 py-4 min-w-[140px]">
      <p className="text-xs text-ink-muted">{label}</p>
      <p className="text-xl font-semibold text-ink dark:text-ink-inverted mt-1">{value}</p>
    </div>
  );
}

function SimpleList<T>({ items, empty, render }: { items: T[]; empty: string; render: (item: T) => React.ReactNode }) {
  if (items.length === 0) return <p className="text-sm text-ink-muted">{empty}</p>;
  return (
    <ul className="space-y-1">
      {items.map((item, i) => (
        <li
          key={i}
          className="flex items-center gap-3 px-3 py-2 text-sm bg-white dark:bg-surface-dark-elevated border border-border-light dark:border-border-dark rounded-lg"
        >
          {render(item)}
        </li>
      ))}
    </ul>
  );
}
