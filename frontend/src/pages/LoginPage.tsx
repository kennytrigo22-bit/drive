import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { api } from "@/lib/api";
import type { AuthUser } from "@/types/auth";

type Step = "email" | "code";

export function LoginPage({ onAuthenticated }: { onAuthenticated: (user: AuthUser) => void }) {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function handleRequestCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api.get("/auth/csrf");
      const { data } = await api.post("/auth/request-code", { email });
      setInfo(data.message);
      setStep("code");
    } catch {
      setError("Une erreur est survenue. Réessayez.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { data } = await api.post("/auth/verify-code", { email, code });
      onAuthenticated(data.user as AuthUser);
    } catch (err: any) {
      setError(err?.response?.data?.message ?? "Code invalide ou expiré.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface dark:bg-surface-dark px-4">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="w-full max-w-sm bg-white dark:bg-surface-dark-elevated border border-border-light dark:border-border-dark rounded-2xl p-8 shadow-sm"
      >
        <div className="mb-8 text-center">
          <img src="/favicon.png" alt="EQUILIBRE DRIVE" className="w-12 h-12 mx-auto mb-4 rounded-xl" />
          <h1 className="text-xl font-semibold text-ink dark:text-ink-inverted">EQUILIBRE DRIVE</h1>
          <p className="text-sm text-ink-muted mt-1">Espace documentaire privé d'EQUILIBRE Groupe</p>
        </div>

        <AnimatePresence mode="wait">
          {step === "email" ? (
            <motion.form
              key="email"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onSubmit={handleRequestCode}
              className="space-y-4"
            >
              <label className="block">
                <span className="text-sm text-ink-muted">Adresse e-mail</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="prenom.nom@equilibregroupe.com"
                  className="mt-1 w-full rounded-xl border border-border-light dark:border-border-dark bg-transparent px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-brand-500"
                />
              </label>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium py-2.5 transition-colors disabled:opacity-60"
              >
                {loading ? "Envoi en cours…" : "Recevoir un code"}
              </button>
            </motion.form>
          ) : (
            <motion.form
              key="code"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onSubmit={handleVerifyCode}
              className="space-y-4"
            >
              {info && <p className="text-sm text-ink-muted">{info}</p>}
              <label className="block">
                <span className="text-sm text-ink-muted">Code reçu par e-mail</span>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  autoFocus
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="000000"
                  className="mt-1 w-full rounded-xl border border-border-light dark:border-border-dark bg-transparent px-4 py-2.5 text-center text-lg tracking-[0.4em] outline-none focus:ring-2 focus:ring-brand-500"
                />
              </label>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium py-2.5 transition-colors disabled:opacity-60"
              >
                {loading ? "Vérification…" : "Se connecter"}
              </button>
              <button
                type="button"
                onClick={() => setStep("email")}
                className="w-full text-xs text-ink-muted hover:text-ink"
              >
                Utiliser une autre adresse
              </button>
            </motion.form>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
