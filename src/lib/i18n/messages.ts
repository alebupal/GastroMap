import es from "@/locales/es.json";
import en from "@/locales/en.json";
import { DEFAULT_LOCALE, FALLBACK_LOCALE, type Locale } from "./config";
import { flattenMessages, translateWithFallback, type Messages } from "./flatten";

export type { Messages };

// Registro estático (servidor): al añadir un idioma, importa su JSON aquí.
const ALL: Record<Locale, Messages> = {
  es: flattenMessages(es),
  en: flattenMessages(en),
};

export function getMessages(locale: Locale): Messages {
  return ALL[locale] ?? ALL[DEFAULT_LOCALE];
}

export function getLocaleNames(): Array<{ code: Locale; name: string }> {
  return (Object.keys(ALL) as Locale[]).map((code) => ({
    code,
    name: ALL[code]["meta.name"] || (code === "es" ? "Español" : "English"),
  }));
}

/** Traduce una clave con interpolación {param}. Cae a FALLBACK_LOCALE y luego a la propia clave. */
export function translate(
  messages: Messages,
  key: string,
  params?: Record<string, string | number>
): string {
  return translateWithFallback(messages, ALL[FALLBACK_LOCALE], key, params);
}
