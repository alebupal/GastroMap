export type AppRuntimeMode = "server" | "local";

export type ServerOnlyFeature =
  | "groups"
  | "polls"
  | "activity_feed"
  | "explore"
  | "public_links"
  | "admin";

export interface AppCapabilities {
  mode: AppRuntimeMode;
  isLocal: boolean;
  isServer: boolean;
  canUseGroups: boolean;
  canUsePolls: boolean;
  canUseActivityFeed: boolean;
  canUseExplore: boolean;
  canSharePublicLinks: boolean;
  canUseAdmin: boolean;
  canConnectServer: boolean;
}

export const RUNTIME_MODE_STORAGE_KEY = "gastromap_runtime_mode";
export const SERVER_URL_STORAGE_KEY = "gastromap_server_url";

/**
 * Normaliza el modo de ejecución; por defecto siempre es "server" en la web.
 */
export function resolveRuntimeMode(rawMode?: string | null): AppRuntimeMode {
  return rawMode === "local" ? "local" : "server";
}

/**
 * Devuelve las capacidades habilitadas según el modo de ejecución actual.
 */
export function getAppCapabilities(mode: AppRuntimeMode): AppCapabilities {
  const isServer = mode === "server";
  return {
    mode,
    isLocal: !isServer,
    isServer,
    canUseGroups: isServer,
    canUsePolls: isServer,
    canUseActivityFeed: isServer,
    canUseExplore: isServer,
    canSharePublicLinks: isServer,
    canUseAdmin: isServer,
    canConnectServer: !isServer,
  };
}

/**
 * Comprueba si una funcionalidad concreta está disponible en el modo indicado.
 */
export function isFeatureAvailableInMode(
  feature: ServerOnlyFeature,
  mode: AppRuntimeMode
): boolean {
  const caps = getAppCapabilities(mode);
  switch (feature) {
    case "groups":
      return caps.canUseGroups;
    case "polls":
      return caps.canUsePolls;
    case "activity_feed":
      return caps.canUseActivityFeed;
    case "explore":
      return caps.canUseExplore;
    case "public_links":
      return caps.canSharePublicLinks;
    case "admin":
      return caps.canUseAdmin;
  }
}

/**
 * Normaliza y valida una URL de servidor GastroMap introducida por el usuario.
 */
export function normalizeServerUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed);
  const withProtocol = hasScheme ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (!parsed.hostname) return null;
    return `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}`;
  } catch {
    return null;
  }
}

/**
 * Extrae título y URL/coordenadas desde un texto compartido (p. ej. Google Maps).
 */
export function extractSharedPlaceParts(rawText: string): {
  title: string;
  url: string;
} {
  const trimmed = (rawText || "").trim();
  if (!trimmed) return { title: "", url: "" };

  const urlMatch = trimmed.match(/https?:\/\/\S+/i);
  const url = urlMatch ? urlMatch[0].replace(/[),.;]+$/, "") : "";

  const remainingLines = trimmed
    .replace(urlMatch ? urlMatch[0] : "", "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(
      (line) =>
        Boolean(line) &&
        !/^(compartido desde|shared (?:via|from)|google maps)/i.test(line)
    );

  const title = remainingLines[0] || "";
  return { title, url: url || (title ? "" : trimmed) };
}

/**
 * Detecta si la app se está ejecutando dentro del contenedor nativo Android (Capacitor).
 */
export function isNativeAndroidPlatform(): boolean {
  if (typeof window === "undefined") return false;
  const cap = (window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string };
  }).Capacitor;
  if (!cap?.isNativePlatform?.()) return false;
  return typeof cap.getPlatform === "function" ? cap.getPlatform() === "android" : true;
}

/**
 * Construye una URL `geo:` en Android nativo para abrir directamente Google Maps / Waze app,
 * o devuelve la URL web de respaldo en navegador.
 */
export function buildNativeMapUrl(params: {
  latitude?: number | null;
  longitude?: number | null;
  name?: string | null;
  fallbackUrl?: string | null;
}): string | null {
  const { latitude, longitude, name, fallbackUrl } = params;
  if (
    isNativeAndroidPlatform() &&
    typeof latitude === "number" &&
    typeof longitude === "number" &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude)
  ) {
    const label = name ? `(${encodeURIComponent(name)})` : "";
    return `geo:${latitude},${longitude}?q=${latitude},${longitude}${label}`;
  }
  return fallbackUrl ?? null;
}
