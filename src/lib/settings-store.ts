import { eq } from "drizzle-orm";
import { db } from "@/db";
import { appSettings } from "@/db/schema";

/**
 * Acceso INTERNO a `app_settings` (solo servidor).
 *
 * Importante: este módulo NO lleva la directiva "use server" a propósito. Todo lo exportado
 * desde un archivo "use server" se convierte en un endpoint invocable desde el navegador,
 * por lo que `getSetting` nunca debe vivir en `src/lib/actions/settings.ts`.
 */
export async function getSetting(key: string): Promise<string | null> {
  try {
    const [row] = await db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, key))
      .limit(1);
    return row?.value ?? null;
  } catch {
    return null;
  }
}

/** Prefijo que marca un valor de `app_settings` cifrado con AES-256-GCM. */
export const ENCRYPTED_SETTING_PREFIX = "enc:v1:";

/**
 * Lee un ajuste secreto: si está cifrado (`enc:v1:`) lo descifra; si es un valor antiguo en texto
 * plano lo devuelve tal cual (se cifrará la próxima vez que el administrador lo guarde).
 */
export async function getSecretSetting(key: string): Promise<string | null> {
  const raw = await getSetting(key);
  if (!raw) return null;
  if (!raw.startsWith(ENCRYPTED_SETTING_PREFIX)) return raw;
  const { decryptApiKey } = await import("@/lib/places-api");
  return decryptApiKey(raw.slice(ENCRYPTED_SETTING_PREFIX.length));
}

/** Ajustes cuyo valor se guarda cifrado en reposo. */
export const SECRET_SETTING_KEYS = new Set<string>(["google_places_api_key"]);
