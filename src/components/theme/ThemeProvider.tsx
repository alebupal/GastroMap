"use client";

import { createContext, useContext, useEffect, useState } from "react";

type Theme = "light" | "dark";

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: "dark",
  toggleTheme: () => {},
  setTheme: () => {},
});

const LIGHT_THEME_COLOR = "#faf8ff";
const DARK_THEME_COLOR = "#0b1120";

/** Sincroniza colorScheme y las etiquetas <meta name="theme-color"> con el tema activo. */
function syncStatusBarTheme(t: Theme) {
  if (typeof document === "undefined") return;
  document.documentElement.style.colorScheme = t;
  const color = t === "dark" ? DARK_THEME_COLOR : LIGHT_THEME_COLOR;
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  if (metas.length > 0) {
    metas.forEach((meta) => meta.setAttribute("content", color));
  } else if (document.head) {
    const meta = document.createElement("meta");
    meta.setAttribute("name", "theme-color");
    meta.setAttribute("content", color);
    document.head.appendChild(meta);
  }
  const nativeBars = (window as unknown as {
    GastroMapStatusBar?: { setSystemBars?: (hexColor: string, isLight: boolean) => void };
  }).GastroMapStatusBar;
  nativeBars?.setSystemBars?.(color, t === "light");
}

function applyThemeClass(t: Theme) {
  const root = document.documentElement;
  root.classList.toggle("dark", t === "dark");
  root.classList.toggle("light", t === "light");
  syncStatusBarTheme(t);
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("dark");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

    // 1. Leer preferencia guardada o del sistema
    const saved = localStorage.getItem("gastromap_theme") as Theme | null;
    const initialTheme: Theme =
      saved === "light" || saved === "dark"
        ? saved
        : mediaQuery.matches
        ? "dark"
        : "light";

    setThemeState(initialTheme);
    applyThemeClass(initialTheme);
    setMounted(true);

    // 2. Seguir cambios del sistema si el usuario no fijó tema manual
    const handleSystemThemeChange = (e: MediaQueryListEvent) => {
      const manualTheme = localStorage.getItem("gastromap_theme");
      if (manualTheme === "light" || manualTheme === "dark") return;
      const nextTheme: Theme = e.matches ? "dark" : "light";
      setThemeState(nextTheme);
      applyThemeClass(nextTheme);
    };

    mediaQuery.addEventListener("change", handleSystemThemeChange);
    return () => {
      mediaQuery.removeEventListener("change", handleSystemThemeChange);
    };
  }, []);

  function setTheme(newTheme: Theme) {
    const commit = () => {
      setThemeState(newTheme);
      localStorage.setItem("gastromap_theme", newTheme);
      applyThemeClass(newTheme);
    };

    if (
      typeof document !== "undefined" &&
      "startViewTransition" in document &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      (document as Document & { startViewTransition: (cb: () => void) => void }).startViewTransition(
        commit
      );
    } else {
      commit();
    }
  }

  function toggleTheme() {
    const nextTheme: Theme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
  }

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
