"use server";

import { revalidatePath } from "next/cache";
import { eq, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  appSettings,
  places,
  placeOccasions,
  placeTags,
  placeComments,
  userPlaces,
  sharingGroups,
  sharingGroupMembers,
  groupInvitations,
  savedFilters,
  auditLogs,
  invitations,
  sessions,
  users,
  placeLists,
  placeListItems,
} from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import {
  ENCRYPTED_SETTING_PREFIX,
  SECRET_SETTING_KEYS,
  getSecretSetting,
  getSetting,
} from "@/lib/settings-store";

/**
 * Indica si el registro público abierto (/register) está habilitado en la instancia.
 * Permanece desactivado por defecto (solo invitación) hasta que un admin lo active explícitamente en 'true'.
 */
export async function isPublicRegistrationEnabled(): Promise<boolean> {
  const val = await getSetting("allow_public_registration");
  return val === "true";
}

/**
 * Indica si la sección Explorar listas públicas (/explore) está habilitada.
 * Permanece desactivada por defecto hasta que el administrador la active (pensada para instancias con varios usuarios).
 */
export async function isExploreListsEnabled(): Promise<boolean> {
  const val = await getSetting("explore_lists_enabled");
  return val === "true";
}

const ALLOWED_PUBLIC_SETTING_KEYS = new Set([
  "allow_public_registration",
  "explore_lists_enabled",
  "google_places_api_key",
  "places_api_project_monthly_limit",
  "places_api_group_default_quota",
]);

export async function saveSettingAction(key: string, value: string) {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "admin") {
    return { error: "Solo los administradores pueden modificar la configuración." };
  }

  const { getDemoAutoResetConfig } = await import("@/lib/demo-auto-reset");
  if ((await getDemoAutoResetConfig()).locked) {
    return { error: "La configuración global está bloqueada en esta instancia demo." };
  }

  const cleanKey = key.trim();
  if (cleanKey.startsWith("demo_auto_reset_")) {
    return {
      error:
        "Los ajustes de autodestrucción demo solo pueden modificarse desde Administración > Datos Demo.",
    };
  }
  if (!ALLOWED_PUBLIC_SETTING_KEYS.has(cleanKey)) {
    return { error: "Clave de configuración no permitida." };
  }

  const cleanValue = value.trim();

  // Los secretos (p. ej. la clave global de Google Places) se guardan cifrados en reposo.
  let storedValue: string | null = cleanValue || null;
  if (storedValue && SECRET_SETTING_KEYS.has(cleanKey)) {
    const { encryptApiKey } = await import("@/lib/places-api");
    storedValue = `${ENCRYPTED_SETTING_PREFIX}${encryptApiKey(storedValue)}`;
  }

  await db
    .insert(appSettings)
    .values({
      key: cleanKey,
      value: storedValue,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: {
        value: storedValue,
        updatedAt: new Date(),
      },
    });

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "setting",
    entityId: key,
    action: "setting_updated",
    metadata: { key, configured: Boolean(cleanValue) },
  });

  revalidatePath("/");
  revalidatePath("/explore");
  return { success: true };
}

export interface TestGooglePlacesKeyResult {
  ok: boolean;
  code?: "unauthorized" | "empty" | "network" | "api_error";
  status?: number;
  message?: string;
  sampleName?: string;
}

export async function testGooglePlacesApiKeyAction(
  apiKeyInput?: string
): Promise<TestGooglePlacesKeyResult> {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "admin") {
    return { ok: false, code: "unauthorized" };
  }

  const { getDemoAutoResetConfig } = await import("@/lib/demo-auto-reset");
  if ((await getDemoAutoResetConfig()).locked) {
    return { ok: false, code: "unauthorized", message: "Demo bloqueada." };
  }

  const key =
    (apiKeyInput ?? "").trim() ||
    (await getSecretSetting("google_places_api_key"))?.trim() ||
    "";

  if (!key) {
    return { ok: false, code: "empty" };
  }

  try {
    const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": "places.displayName",
      },
      body: JSON.stringify({
        textQuery: "Puerta del Sol, Madrid",
        languageCode: "es",
        maxResultCount: 1,
      }),
      signal: AbortSignal.timeout(6000),
    });

    const data = await res.json().catch(() => null);

    if (!res.ok) {
      return {
        ok: false,
        code: "api_error",
        status: res.status,
        message:
          (typeof data?.error?.message === "string" && data.error.message) ||
          res.statusText ||
          `HTTP ${res.status}`,
      };
    }

    const sampleName =
      Array.isArray(data?.places) && data.places[0]?.displayName?.text
        ? String(data.places[0].displayName.text)
        : undefined;

    return { ok: true, sampleName };
  } catch {
    return { ok: false, code: "network" };
  }
}

export async function resetApplicationAction() {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "admin") {
    return { error: "Solo los administradores pueden resetear la aplicación." };
  }

  const { getDemoAutoResetConfig } = await import("@/lib/demo-auto-reset");
  const demoConfig = await getDemoAutoResetConfig();
  if (demoConfig.locked) {
    return {
      error: demoConfig.envLocked
        ? "La instancia tiene la demo bloqueada por variables de entorno (.env / Docker); no se puede resetear desde la web."
        : "La instancia tiene la demo bloqueada con PIN; desbloquéala en Datos Demo antes de resetear la aplicación.",
    };
  }

  // 1. Limpieza de tablas dependientes de establecimientos
  await db.delete(placeListItems);
  await db.delete(placeLists);
  await db.delete(placeComments);
  await db.delete(placeOccasions);
  await db.delete(placeTags);
  await db.delete(userPlaces);
  await db.delete(places);

  // 2. Limpieza de grupos compartidos e invitaciones
  await db.delete(groupInvitations);
  await db.delete(sharingGroupMembers);
  await db.delete(sharingGroups);
  await db.delete(invitations);

  // 3. Limpieza de filtros guardados y registros de auditoría
  await db.delete(savedFilters);
  await db.delete(auditLogs);

  // 4. Limpieza de sesiones y usuarios excepto el usuario actual
  await db.delete(sessions).where(ne(sessions.userId, currentUser.id));
  await db.delete(users).where(ne(users.id, currentUser.id));

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "system",
    entityId: "app_reset",
    action: "app_reset",
    metadata: { resetBy: currentUser.username || currentUser.name },
  });

  revalidatePath("/");
  revalidatePath("/explore");
  return { success: true };
}

export async function getGlobalApiUsageAction() {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "admin") return null;
  const { getGlobalApiUsageSummary } = await import("@/lib/places-api");
  return getGlobalApiUsageSummary();
}
