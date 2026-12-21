"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  getAppCapabilities,
  normalizeServerUrl,
  resolveRuntimeMode,
  RUNTIME_MODE_STORAGE_KEY,
  SERVER_URL_STORAGE_KEY,
  type AppCapabilities,
  type AppRuntimeMode,
} from "@/lib/app-capabilities";

interface AppModeContextValue extends AppCapabilities {
  serverUrl: string | null;
  setMode: (mode: AppRuntimeMode) => void;
  setServerUrl: (rawUrl: string | null) => void;
}

const DEFAULT_CAPABILITIES = getAppCapabilities("server");

const AppModeContext = createContext<AppModeContextValue>({
  ...DEFAULT_CAPABILITIES,
  serverUrl: null,
  setMode: () => {},
  setServerUrl: () => {},
});

interface AppModeProviderProps {
  children: ReactNode;
  initialMode?: AppRuntimeMode;
}

export function AppModeProvider({
  children,
  initialMode = "server",
}: AppModeProviderProps) {
  const [mode, setModeState] = useState<AppRuntimeMode>(initialMode);
  const [serverUrl, setServerUrlState] = useState<string | null>(null);

  useEffect(() => {
    try {
      const storedMode = window.localStorage.getItem(RUNTIME_MODE_STORAGE_KEY);
      if (storedMode === "local" || storedMode === "server") {
        setModeState(resolveRuntimeMode(storedMode));
      }
      const storedServer = window.localStorage.getItem(SERVER_URL_STORAGE_KEY);
      if (storedServer) {
        setServerUrlState(normalizeServerUrl(storedServer));
      }
    } catch {
      /* Ignorar si localStorage no está disponible */
    }
  }, []);

  const setMode = useCallback((nextMode: AppRuntimeMode) => {
    setModeState(nextMode);
    try {
      window.localStorage.setItem(RUNTIME_MODE_STORAGE_KEY, nextMode);
    } catch {
      /* Ignorar errores de almacenamiento */
    }
  }, []);

  const setServerUrl = useCallback((rawUrl: string | null) => {
    if (!rawUrl) {
      setServerUrlState(null);
      try {
        window.localStorage.removeItem(SERVER_URL_STORAGE_KEY);
      } catch {
        /* Ignorar */
      }
      return;
    }
    const normalized = normalizeServerUrl(rawUrl);
    if (!normalized) return;
    setServerUrlState(normalized);
    try {
      window.localStorage.setItem(SERVER_URL_STORAGE_KEY, normalized);
    } catch {
      /* Ignorar */
    }
  }, []);

  const value = useMemo<AppModeContextValue>(() => {
    const caps = getAppCapabilities(mode);
    return {
      ...caps,
      serverUrl,
      setMode,
      setServerUrl,
    };
  }, [mode, serverUrl, setMode, setServerUrl]);

  return <AppModeContext.Provider value={value}>{children}</AppModeContext.Provider>;
}

export function useAppMode(): AppModeContextValue {
  return useContext(AppModeContext);
}
