export type AdFreePlanId = "monthly" | "yearly" | "lifetime";
export type AppEdition = "oss" | "playStore";

export function resolveAppEdition(raw?: string | null): AppEdition {
  const normalized = (raw ?? process.env.NEXT_PUBLIC_EDITION ?? "").trim().toLowerCase();
  return normalized === "playstore" || normalized === "play_store" || normalized === "play"
    ? "playStore"
    : "oss";
}

export interface AdFreePlan {
  id: AdFreePlanId;
  productId: string;
  isSubscription: boolean;
}

export const AD_FREE_PLANS: readonly AdFreePlan[] = [
  { id: "monthly", productId: "gastromap_plus_monthly", isSubscription: true },
  { id: "yearly", productId: "gastromap_plus_yearly", isSubscription: true },
  { id: "lifetime", productId: "gastromap_plus_lifetime", isSubscription: false },
] as const;

export const DEFAULT_AD_FREE_ENTITLEMENT = "ad_free";

export interface MonetizationStateInput {
  isNativeAndroid: boolean;
  isAdFree: boolean;
  bannerId?: string | null;
  activePlan?: AdFreePlanId | null;
  /**
   * Edición de distribución ("oss" sin anuncios/pagos vs "playStore").
   * Si se omite en llamadas previas, se mantiene el comportamiento legacy
   * controlado por `isNativeAndroid`, `isAdFree` y `bannerId`.
   */
  edition?: AppEdition;
  /**
   * Regla estricta Open Core: si la app está conectada a un servidor propio
   * (self-hosted), los anuncios se desactivan automáticamente.
   */
  isServerMode?: boolean;
}

export interface MonetizationState {
  isNativeAndroid: boolean;
  isAdFree: boolean;
  shouldShowAds: boolean;
  bannerId: string | null;
  activePlan: AdFreePlanId | null;
}

/**
 * Determina si se deben mostrar anuncios.
 * En web/PWA/Docker (isNativeAndroid === false), en edición OSS o en modo servidor
 * propio siempre devuelve shouldShowAds: false.
 */
export function resolveMonetizationState(
  input: MonetizationStateInput
): MonetizationState {
  const normalizedBanner = input.bannerId?.trim() || null;
  const blockedByEdition = input.edition === "oss";
  const blockedByServerMode = Boolean(input.isServerMode);
  const shouldShowAds =
    Boolean(input.isNativeAndroid) &&
    !blockedByEdition &&
    !blockedByServerMode &&
    !input.isAdFree &&
    Boolean(normalizedBanner);

  return {
    isNativeAndroid: Boolean(input.isNativeAndroid),
    isAdFree: blockedByEdition ? true : Boolean(input.isAdFree),
    shouldShowAds,
    bannerId: shouldShowAds ? normalizedBanner : null,
    activePlan: input.isAdFree ? (input.activePlan ?? null) : null,
  };
}

/**
 * Comprueba si un mapa de entitlements (RevenueCat / Play Billing) incluye acceso sin anuncios.
 */
export function hasActiveAdFreeEntitlement(
  activeEntitlements: Record<string, { isActive?: boolean } | boolean> | null | undefined,
  entitlementId: string = DEFAULT_AD_FREE_ENTITLEMENT
): boolean {
  if (!activeEntitlements) return false;
  const entry = activeEntitlements[entitlementId];
  if (typeof entry === "boolean") return entry;
  return Boolean(entry && entry.isActive);
}
