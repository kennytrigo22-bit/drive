import { createContext, useContext, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

interface PromptOptions {
  title: string;
  placeholder?: string;
  defaultValue?: string;
  confirmLabel?: string;
}

const PromptContext = createContext<((options: PromptOptions) => Promise<string | null>) | null>(null);

export function PromptProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{ options: PromptOptions; resolve: (value: string | null) => void } | null>(null);
  const [value, setValue] = useState("");

  const prompt = (options: PromptOptions) => {
    setValue(options.defaultValue ?? "");
    return new Promise<string | null>((resolve) => {
      setState({ options, resolve });
    });
  };

  function close(result: string | null) {
    state?.resolve(result);
    setState(null);
  }

  return (
    <PromptContext.Provider value={prompt}>
      {children}
      <AnimatePresence>
        {state && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
            onClick={() => close(null)}
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.95, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.15 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => {
                e.preventDefault();
                if (value.trim()) close(value.trim());
              }}
              className="bg-white dark:bg-surface-dark-elevated rounded-2xl shadow-2xl max-w-sm w-full p-6"
            >
              <h2 className="text-sm font-semibold text-ink dark:text-ink-inverted mb-3">{state.options.title}</h2>
              <input
                autoFocus
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={state.options.placeholder}
                onFocus={(e) => e.target.select()}
                className="w-full rounded-lg border border-border-light dark:border-border-dark bg-transparent px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-brand-500"
              />
              <div className="flex justify-end gap-2 mt-5">
                <button type="button" onClick={() => close(null)} className="px-3 py-1.5 text-sm rounded-lg text-ink-muted hover:bg-surface">
                  Annuler
                </button>
                <button type="submit" className="px-3 py-1.5 text-sm rounded-lg bg-brand-500 hover:bg-brand-600 text-white">
                  {state.options.confirmLabel ?? "Valider"}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </PromptContext.Provider>
  );
}

export function usePrompt() {
  const ctx = useContext(PromptContext);
  if (!ctx) throw new Error("usePrompt must be used within a PromptProvider");
  return ctx;
}
