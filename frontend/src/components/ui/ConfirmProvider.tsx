import { createContext, useCallback, useContext, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle } from "lucide-react";

interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  danger?: boolean;
}

const ConfirmContext = createContext<((options: ConfirmOptions) => Promise<boolean>) | null>(null);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{ options: ConfirmOptions; resolve: (value: boolean) => void } | null>(null);

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setState({ options, resolve });
    });
  }, []);

  function close(value: boolean) {
    state?.resolve(value);
    setState(null);
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <AnimatePresence>
        {state && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
            onClick={() => close(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.15 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-surface-dark-elevated rounded-2xl shadow-2xl max-w-sm w-full p-6"
            >
              <div className="flex items-start gap-3">
                {state.options.danger && (
                  <div className="shrink-0 w-9 h-9 rounded-full bg-red-50 dark:bg-red-500/10 flex items-center justify-center">
                    <AlertTriangle size={18} className="text-red-500" />
                  </div>
                )}
                <div>
                  <h2 className="text-sm font-semibold text-ink dark:text-ink-inverted">{state.options.title}</h2>
                  {state.options.description && (
                    <p className="text-sm text-ink-muted mt-1">{state.options.description}</p>
                  )}
                </div>
              </div>
              <div className="flex justify-end gap-2 mt-5">
                <button
                  onClick={() => close(false)}
                  className="px-3 py-1.5 text-sm rounded-lg text-ink-muted hover:bg-surface"
                >
                  Annuler
                </button>
                <button
                  onClick={() => close(true)}
                  className={`px-3 py-1.5 text-sm rounded-lg text-white ${
                    state.options.danger ? "bg-red-500 hover:bg-red-600" : "bg-brand-500 hover:bg-brand-600"
                  }`}
                >
                  {state.options.confirmLabel ?? "Confirmer"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error("useConfirm must be used within a ConfirmProvider");
  return ctx;
}
