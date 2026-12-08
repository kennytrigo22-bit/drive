import { Sun, Moon, Monitor } from "lucide-react";
import { useTheme } from "@/lib/useTheme";
import type { Theme } from "@/lib/theme";

const OPTIONS: { value: Theme; icon: React.ReactNode; label: string }[] = [
  { value: "light", icon: <Sun size={14} />, label: "Clair" },
  { value: "dark", icon: <Moon size={14} />, label: "Sombre" },
  { value: "system", icon: <Monitor size={14} />, label: "Système" },
];

export function ThemeToggle() {
  const [theme, setTheme] = useTheme();

  return (
    <div className="flex items-center gap-0.5 p-1 rounded-lg bg-surface dark:bg-surface-dark">
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          onClick={() => setTheme(option.value)}
          title={option.label}
          className={`p-1.5 rounded-md transition-colors ${
            theme === option.value
              ? "bg-white dark:bg-surface-dark-elevated text-brand-600 shadow-sm"
              : "text-ink-muted hover:text-ink dark:hover:text-ink-inverted"
          }`}
        >
          {option.icon}
        </button>
      ))}
    </div>
  );
}
