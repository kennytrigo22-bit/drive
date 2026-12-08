import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Link2, Users, Lock, Copy, Check, Trash2 } from "lucide-react";
import * as shareLib from "@/lib/share";
import type { AccessLevel } from "@/types/share";
import type { ShareLinkInfo } from "@/types/share";

type Tab = "people" | "link" | "protection";

export function ShareModal({
  target,
  itemName,
  isFolder,
  onClose,
}: {
  target: { folderId?: string; fileId?: string };
  itemName: string;
  isFolder: boolean;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>("people");

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-40 bg-black/50 flex items-center justify-center p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.97, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97 }}
          transition={{ duration: 0.18 }}
          onClick={(e) => e.stopPropagation()}
          className="bg-white dark:bg-surface-dark-elevated w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden"
        >
          <div className="flex items-center justify-between px-5 py-4 border-b border-border-light dark:border-border-dark">
            <div>
              <h2 className="text-sm font-semibold text-ink dark:text-ink-inverted">Partager</h2>
              <p className="text-xs text-ink-muted truncate">{itemName}</p>
            </div>
            <button onClick={onClose} className="p-1.5 rounded hover:bg-surface text-ink-muted">
              <X size={18} />
            </button>
          </div>

          <div className="flex gap-1 px-5 pt-3">
            <TabButton active={tab === "people"} onClick={() => setTab("people")} icon={<Users size={14} />} label="Personnes" />
            <TabButton active={tab === "link"} onClick={() => setTab("link")} icon={<Link2 size={14} />} label="Lien" />
            {isFolder && (
              <TabButton active={tab === "protection"} onClick={() => setTab("protection")} icon={<Lock size={14} />} label="Protection" />
            )}
          </div>

          <div className="p-5">
            {tab === "people" && <PeopleTab target={target} />}
            {tab === "link" && <LinkTab target={target} />}
            {tab === "protection" && isFolder && target.folderId && <ProtectionTab folderId={target.folderId} />}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

function TabButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg ${
        active ? "bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300" : "text-ink-muted hover:bg-surface"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function PeopleTab({ target }: { target: { folderId?: string; fileId?: string } }) {
  const [emails, setEmails] = useState("");
  const [accessLevel, setAccessLevel] = useState<AccessLevel>("VIEWER");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSend() {
    const recipientEmails = emails
      .split(/[,\n]/)
      .map((e) => e.trim())
      .filter(Boolean);
    if (recipientEmails.length === 0) return;

    setSending(true);
    setError(null);
    try {
      await shareLib.createShare({ ...target, accessLevel, recipientEmails, message: message || undefined });
      setSent(true);
      setEmails("");
      setMessage("");
      setTimeout(() => setSent(false), 2500);
    } catch {
      setError("Impossible d'envoyer le partage. Vérifiez les adresses saisies.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-3">
      <textarea
        value={emails}
        onChange={(e) => setEmails(e.target.value)}
        placeholder="Adresses e-mail séparées par une virgule"
        rows={2}
        className="w-full rounded-lg border border-border-light dark:border-border-dark bg-transparent px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-brand-500"
      />
      <div className="flex items-center gap-3">
        <select
          value={accessLevel}
          onChange={(e) => setAccessLevel(e.target.value as AccessLevel)}
          className="rounded-lg border border-border-light dark:border-border-dark bg-transparent px-2 py-1.5 text-sm"
        >
          <option value="VIEWER">Lecteur</option>
          <option value="EDITOR">Lecteur et éditeur</option>
          <option value="MANAGER">Gestionnaire</option>
        </select>
      </div>
      <input
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        placeholder="Message (facultatif)"
        className="w-full rounded-lg border border-border-light dark:border-border-dark bg-transparent px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-brand-500"
      />
      {error && <p className="text-xs text-red-600">{error}</p>}
      <button
        onClick={handleSend}
        disabled={sending || !emails.trim()}
        className="w-full rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium py-2 disabled:opacity-50"
      >
        {sent ? "Envoyé ✓" : sending ? "Envoi…" : "Envoyer"}
      </button>
    </div>
  );
}

function LinkTab({ target }: { target: { folderId?: string; fileId?: string } }) {
  const [links, setLinks] = useState<ShareLinkInfo[]>([]);
  const [url, setUrl] = useState<string | null>(null);
  const [accessLevel, setAccessLevel] = useState<AccessLevel>("VIEWER");
  const [allowDownload, setAllowDownload] = useState(true);
  const [password, setPassword] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [copied, setCopied] = useState(false);
  const [creating, setCreating] = useState(false);

  async function refresh() {
    setLinks(await shareLib.listShareLinks(target));
  }

  useEffect(() => {
    refresh();
  }, []);

  async function handleCreate() {
    setCreating(true);
    try {
      const result = await shareLib.createShareLink({
        ...target,
        accessLevel,
        allowDownload,
        password: password || undefined,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
      });
      setUrl(result.url);
      setPassword("");
      refresh();
    } finally {
      setCreating(false);
    }
  }

  function copyUrl() {
    if (!url) return;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="space-y-4">
      {url && (
        <div className="flex items-center gap-2 bg-surface rounded-lg px-3 py-2">
          <input readOnly value={url} className="flex-1 bg-transparent text-xs text-ink-muted outline-none" />
          <button onClick={copyUrl} className="text-brand-600">
            {copied ? <Check size={16} /> : <Copy size={16} />}
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <select value={accessLevel} onChange={(e) => setAccessLevel(e.target.value as AccessLevel)} className="rounded-lg border border-border-light dark:border-border-dark bg-transparent px-2 py-1.5 text-sm">
          <option value="VIEWER">Lecteur</option>
          <option value="EDITOR">Lecteur et éditeur</option>
        </select>
        <label className="flex items-center gap-2 text-sm text-ink-muted">
          <input type="checkbox" checked={allowDownload} onChange={(e) => setAllowDownload(e.target.checked)} />
          Autoriser le téléchargement
        </label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Mot de passe (facultatif)"
          className="rounded-lg border border-border-light dark:border-border-dark bg-transparent px-2 py-1.5 text-sm"
        />
        <input
          type="date"
          value={expiresAt}
          onChange={(e) => setExpiresAt(e.target.value)}
          className="rounded-lg border border-border-light dark:border-border-dark bg-transparent px-2 py-1.5 text-sm"
        />
      </div>

      <button
        onClick={handleCreate}
        disabled={creating}
        className="w-full rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium py-2 disabled:opacity-50"
      >
        {creating ? "Création…" : "Créer un nouveau lien"}
      </button>

      {links.length > 0 && (
        <ul className="space-y-1.5 pt-2 border-t border-border-light dark:border-border-dark">
          {links.map((link) => (
            <li key={link.id} className="flex items-center justify-between text-xs text-ink-muted">
              <span>
                {link.accessLevel === "VIEWER" ? "Lecteur" : "Éditeur"} · {link.accessCount} accès
                {link.hasPassword ? " · protégé" : ""}
                {link.expiresAt ? ` · expire le ${new Date(link.expiresAt).toLocaleDateString("fr-FR")}` : ""}
              </span>
              <button
                onClick={() => shareLib.revokeShareLink(link.id).then(refresh)}
                className="text-red-500 hover:text-red-600"
              >
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ProtectionTab({ folderId }: { folderId: string }) {
  const [password, setPassword] = useState("");
  const [saved, setSaved] = useState(false);

  async function handleSet() {
    if (!password) return;
    await shareLib.setFolderPassword(folderId, password);
    setSaved(true);
    setPassword("");
    setTimeout(() => setSaved(false), 2000);
  }

  async function handleRemove() {
    await shareLib.removeFolderPassword(folderId);
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-ink-muted">
        Ce mot de passe s'ajoute aux permissions existantes — il ne les remplace jamais. Toute personne
        ouvrant ce dossier devra le saisir, en plus d'avoir un accès autorisé.
      </p>
      <input
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder="Nouveau mot de passe"
        className="w-full rounded-lg border border-border-light dark:border-border-dark bg-transparent px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-brand-500"
      />
      <div className="flex gap-2">
        <button onClick={handleSet} className="flex-1 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-sm py-2">
          {saved ? "Enregistré ✓" : "Définir"}
        </button>
        <button onClick={handleRemove} className="flex-1 rounded-lg border border-border-light dark:border-border-dark text-sm py-2 text-ink-muted">
          Retirer la protection
        </button>
      </div>
    </div>
  );
}
