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
import { useRouter } from "next/navigation";
import esRaw from "@/locales/es.json";
import { LOCALE_COOKIE, type Locale } from "./config";
import { flattenMessages, translateWithFallback, type Messages } from "./flatten";
import { updateUserLocaleAction } from "@/lib/actions/auth";

const ES_MESSAGES: Messages = flattenMessages(esRaw);
let cachedEnMessages: Messages | null = null;

async function loadEnMessages(): Promise<Messages> {
  if (cachedEnMessages) return cachedEnMessages;
  const mod = await import("@/locales/en.json");
  cachedEnMessages = flattenMessages(mod.default);
  return cachedEnMessages;
}

interface I18nContextValue {
  locale: Locale;
  messages: Messages;
  t: (key: string, params?: Record<string, string | number>) => string;
  setLocale: (locale: Locale) => void;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({
  locale: initialLocale,
  messages: initialMessages,
  children,
}: {
  locale: Locale;
  messages: Messages;
  children: ReactNode;
}) {
  const router = useRouter();
  const [currentLocale, setCurrentLocale] = useState<Locale>(initialLocale);
  const [enMessages, setEnMessages] = useState<Messages | null>(() => {
    if (initialLocale === "en" && initialMessages && Object.keys(initialMessages).length > 0) {
      cachedEnMessages = initialMessages;
      return initialMessages;
    }
    return cachedEnMessages;
  });

  useEffect(() => {
    if (currentLocale !== "en" || enMessages) return;
    let active = true;
    void loadEnMessages().then((loaded) => {
      if (active) setEnMessages(loaded);
    });
    return () => {
      active = false;
    };
  }, [currentLocale, enMessages]);

  const messages = useMemo(() => {
    if (currentLocale === "en") {
      return enMessages ?? ES_MESSAGES;
    }
    return ES_MESSAGES;
  }, [currentLocale, enMessages]);

  const t = useCallback(
    (key: string, params?: Record<string, string | number>) =>
      translateWithFallback(messages, ES_MESSAGES, key, params),
    [messages]
  );

  const setLocale = useCallback(
    (next: Locale) => {
      setCurrentLocale(next);
      if (next === "en" && !cachedEnMessages) {
        void loadEnMessages().then(setEnMessages);
      }
      if (typeof document !== "undefined") {
        document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
      }
      // Persistir preferencia de idioma en el perfil de usuario en base de datos
      updateUserLocaleAction(next).catch(() => {});
      router.refresh();
    },
    [router]
  );

  const value = useMemo(
    () => ({ locale: currentLocale, messages, t, setLocale }),
    [currentLocale, messages, t, setLocale]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useT() {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    return {
      locale: "es" as Locale,
      t: (key: string) => key,
      setLocale: () => {},
    };
  }
  return ctx;
}
