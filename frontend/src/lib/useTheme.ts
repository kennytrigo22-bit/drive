import { useCallback, useState } from "react";
import { getStoredTheme, setTheme as persistTheme, type Theme } from "@/lib/theme";

export function useTheme(): [Theme, (theme: Theme) => void] {
  const [theme, setThemeState] = useState<Theme>(getStoredTheme());

  const setTheme = useCallback((next: Theme) => {
    persistTheme(next);
    setThemeState(next);
  }, []);

  return [theme, setTheme];
}
