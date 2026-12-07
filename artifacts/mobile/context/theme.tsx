import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

export type ThemeMode = "primary" | "secondary";

interface ThemeCtx {
  mode: ThemeMode;
  isDark: boolean;
  toggleTheme: () => void;
}

/* Default is light ("secondary"); dark ("primary") only when the user picks it with the theme button.
   Was: default "primary" (dark) — the saved choice still wins either way. */
const ThemeContext = createContext<ThemeCtx>({
  mode: "secondary",
  isDark: false,
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>("secondary"); // was "primary"

  useEffect(() => {
    AsyncStorage.getItem("theme-storage")
      .then((v) => { if (v === "primary" || v === "secondary") setMode(v); }) // was: only restored "secondary"
      .catch(() => {});
  }, []);

  const toggleTheme = useCallback(() => {
    setMode((prev) => {
      const next: ThemeMode = prev === "primary" ? "secondary" : "primary";
      AsyncStorage.setItem("theme-storage", next).catch(() => {});
      return next;
    });
  }, []);

  return (
    <ThemeContext.Provider value={{ mode, isDark: mode === "primary", toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
