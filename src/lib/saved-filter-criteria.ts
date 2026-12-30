/**
 * Tipos, validación Zod y utilidades puras para serializar y restaurar los criterios
 * de filtros guardados en el explorador (`SavedFilterCriteria`).
 */
import { z } from "zod";

export const MAX_FILTER_ITEMS = 50;
export const MAX_FILTER_STRING_LENGTH = 120;
export const MAX_SEARCH_TEXT_LENGTH = 200;

export type SavedFilterExperience =
  | "all"
  | "visited_by_me"
  | "visited_by_others"
  | "untried"
  | "favorite"
  | "pending";

export type SavedFilterSortBy =
  | "recent"
  | "for_you"
  | "distance"
  | "name"
  | "price_asc"
  | "price_desc"
  | "rating";

export type SavedFilterFriendsMode =
  | "untried_or_pending"
  | "pending_all"
  | "pending_any"
  | "pending_any_even_visited"
  | "favorites_any"
  | "favorites_all"
  | "favorite_for_new"
  | "rated_high_any"
  | "discover_for_some"
  | "visited_all"
  | "added_by_group";

export interface SavedFilterCriteria {
  textSearch?: string;
  selectedCountries?: string[];
  selectedCities?: string[];
  selectedTowns?: string[];
  selectedOccasions?: string[];
  selectedTags?: string[];
  selectedDishes?: string[];
  selectedPrices?: string[];
  minRating?: number | null;
  experienceFilter?: SavedFilterExperience;
  selectedFriendIds?: string[];
  friendsFilterMode?: SavedFilterFriendsMode;
  includeMeWithFriends?: boolean;
  onlyAddedByMe?: boolean;
  onlyGroupUntried?: boolean;
  onlyGroupGems?: boolean;
  onlyFavorites?: boolean;
  onlyPending?: boolean;
  onlyWithDishes?: boolean;
  selectedSpaceFilterIds?: string[];
  showClosedPlaces?: boolean;
  radiusKm?: number | null;
  sortBy?: SavedFilterSortBy;
  // Alias heredados soportados al leer criterios antiguos o de demo
  prices?: string[];
  occasions?: string[];
  tags?: string[];
  countries?: string[];
  country?: string;
  cities?: string[];
  city?: string;
  towns?: string[];
  town?: string;
}

export interface NormalizedSavedFilterState {
  textSearch: string;
  selectedCountries: string[];
  selectedCities: string[];
  selectedTowns: string[];
  selectedOccasions: string[];
  selectedTags: string[];
  selectedDishes: string[];
  selectedPrices: string[];
  minRating: number | null;
  experienceFilter: Exclude<SavedFilterExperience, "visited_by_others">;
  selectedFriendIds: string[];
  friendsFilterMode: SavedFilterFriendsMode;
  includeMeWithFriends: boolean;
  onlyAddedByMe: boolean;
  onlyGroupUntried: boolean;
  onlyGroupGems: boolean;
  onlyFavorites: boolean;
  onlyPending: boolean;
  onlyWithDishes: boolean;
  selectedSpaceFilterIds: string[];
  showClosedPlaces: boolean;
  radiusKm: number | null;
  sortBy: SavedFilterSortBy;
}

const VALID_EXPERIENCE = new Set<SavedFilterExperience>([
  "all",
  "visited_by_me",
  "visited_by_others",
  "untried",
  "favorite",
  "pending",
]);

const VALID_SORT = new Set<SavedFilterSortBy>([
  "recent",
  "for_you",
  "distance",
  "name",
  "price_asc",
  "price_desc",
  "rating",
]);

const VALID_FRIENDS_MODE = new Set<SavedFilterFriendsMode>([
  "untried_or_pending",
  "pending_all",
  "pending_any",
  "pending_any_even_visited",
  "favorites_any",
  "favorites_all",
  "favorite_for_new",
  "rated_high_any",
  "discover_for_some",
  "visited_all",
  "added_by_group",
]);

function cleanStringList(values?: unknown): string[] {
  if (!Array.isArray(values)) {
    if (typeof values === "string") {
      const trimmed = values.trim().slice(0, MAX_FILTER_STRING_LENGTH);
      return trimmed ? [trimmed] : [];
    }
    return [];
  }
  const unique = new Set<string>();
  for (const item of values) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim().slice(0, MAX_FILTER_STRING_LENGTH);
    if (trimmed) {
      unique.add(trimmed);
      if (unique.size >= MAX_FILTER_ITEMS) break;
    }
  }
  return Array.from(unique);
}

const limitedStringArraySchema = z
  .array(z.string().max(MAX_FILTER_STRING_LENGTH))
  .max(MAX_FILTER_ITEMS)
  .optional();

export const savedFilterCriteriaSchema = z.object({
  textSearch: z.string().max(MAX_SEARCH_TEXT_LENGTH).optional(),
  selectedCountries: limitedStringArraySchema,
  selectedCities: limitedStringArraySchema,
  selectedTowns: limitedStringArraySchema,
  selectedOccasions: limitedStringArraySchema,
  selectedTags: limitedStringArraySchema,
  selectedDishes: limitedStringArraySchema,
  selectedPrices: limitedStringArraySchema,
  minRating: z.number().min(0).max(10).nullable().optional(),
  experienceFilter: z
    .enum(["all", "visited_by_me", "visited_by_others", "untried", "favorite", "pending"])
    .optional(),
  selectedFriendIds: limitedStringArraySchema,
  friendsFilterMode: z
    .enum([
      "untried_or_pending",
      "pending_all",
      "pending_any",
      "pending_any_even_visited",
      "favorites_any",
      "favorites_all",
      "favorite_for_new",
      "rated_high_any",
      "discover_for_some",
      "visited_all",
      "added_by_group",
    ])
    .optional(),
  includeMeWithFriends: z.boolean().optional(),
  onlyAddedByMe: z.boolean().optional(),
  onlyGroupUntried: z.boolean().optional(),
  onlyGroupGems: z.boolean().optional(),
  onlyFavorites: z.boolean().optional(),
  onlyPending: z.boolean().optional(),
  onlyWithDishes: z.boolean().optional(),
  selectedSpaceFilterIds: limitedStringArraySchema,
  showClosedPlaces: z.boolean().optional(),
  radiusKm: z.number().positive().max(20000).nullable().optional(),
  sortBy: z
    .enum(["recent", "for_you", "distance", "name", "price_asc", "price_desc", "rating"])
    .optional(),
});

/**
 * Valida con Zod y sanitiza los límites de tamaño de un criterio antes de persistirlo en BD.
 */
export function validateSavedFilterCriteria(
  raw: unknown
): { success: true; criteria: SavedFilterCriteria } | { success: false; error: string } {
  const normalized = normalizeSavedFilterCriteria(
    raw && typeof raw === "object" ? (raw as SavedFilterCriteria) : {}
  );
  const compact = buildSavedFilterCriteria(normalized);
  const parsed = savedFilterCriteriaSchema.safeParse(compact);
  if (!parsed.success) {
    return {
      success: false,
      error: "Los criterios del filtro superan los límites permitidos.",
    };
  }
  return { success: true, criteria: parsed.data };
}

function pickFirstStringList(raw: Record<string, unknown>, keys: string[]): string[] {
  for (const key of keys) {
    if (raw[key] !== undefined && raw[key] !== null) {
      return cleanStringList(raw[key]);
    }
  }
  return [];
}

/**
 * Construye un objeto `SavedFilterCriteria` compacto a partir del estado activo
 * del explorador, conservando ubicación, etiquetas, precios, nota y plan con amigos.
 */
export function buildSavedFilterCriteria(
  state: Partial<NormalizedSavedFilterState>
): SavedFilterCriteria {
  const criteria: SavedFilterCriteria = {};

  const text = (state.textSearch || "").trim().slice(0, MAX_SEARCH_TEXT_LENGTH);
  if (text) criteria.textSearch = text;

  const countries = cleanStringList(state.selectedCountries);
  if (countries.length > 0) criteria.selectedCountries = countries;

  const cities = cleanStringList(state.selectedCities);
  if (cities.length > 0) criteria.selectedCities = cities;

  const towns = cleanStringList(state.selectedTowns);
  if (towns.length > 0) criteria.selectedTowns = towns;

  const occasions = cleanStringList(state.selectedOccasions);
  if (occasions.length > 0) criteria.selectedOccasions = occasions;

  const tags = cleanStringList(state.selectedTags);
  if (tags.length > 0) criteria.selectedTags = tags;

  const dishes = cleanStringList(state.selectedDishes);
  if (dishes.length > 0) criteria.selectedDishes = dishes;

  const prices = cleanStringList(state.selectedPrices);
  if (prices.length > 0) criteria.selectedPrices = prices;

  if (typeof state.minRating === "number" && Number.isFinite(state.minRating) && state.minRating > 0) {
    criteria.minRating = state.minRating;
  }

  if (state.experienceFilter && state.experienceFilter !== "all") {
    criteria.experienceFilter = state.experienceFilter;
  }

  const friendIds = cleanStringList(state.selectedFriendIds);
  if (friendIds.length > 0) {
    criteria.selectedFriendIds = friendIds;
    if (state.friendsFilterMode && state.friendsFilterMode !== "untried_or_pending") {
      criteria.friendsFilterMode = state.friendsFilterMode;
    }
    if (state.includeMeWithFriends === false) {
      criteria.includeMeWithFriends = false;
    }
  }

  if (state.onlyAddedByMe) criteria.onlyAddedByMe = true;
  if (state.onlyGroupUntried) criteria.onlyGroupUntried = true;
  if (state.onlyGroupGems) criteria.onlyGroupGems = true;
  if (state.onlyFavorites) criteria.onlyFavorites = true;
  if (state.onlyPending) criteria.onlyPending = true;
  if (state.onlyWithDishes) criteria.onlyWithDishes = true;

  const spaceIds = cleanStringList(state.selectedSpaceFilterIds);
  if (spaceIds.length > 0) criteria.selectedSpaceFilterIds = spaceIds;

  if (state.showClosedPlaces) criteria.showClosedPlaces = true;

  if (typeof state.radiusKm === "number" && Number.isFinite(state.radiusKm) && state.radiusKm > 0) {
    criteria.radiusKm = state.radiusKm;
  }

  if (state.sortBy && state.sortBy !== "recent") {
    criteria.sortBy = state.sortBy;
  }

  return criteria;
}

/**
 * Normaliza un criterio guardado (incluyendo claves heredadas como `prices`,
 * `occasions`, `country` o `city`) devolviendo el estado completo para aplicar al explorador.
 */
export function normalizeSavedFilterCriteria(
  raw?: SavedFilterCriteria | Record<string, unknown> | null
): NormalizedSavedFilterState {
  const source = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;

  const rawExp =
    typeof source.experienceFilter === "string" &&
    VALID_EXPERIENCE.has(source.experienceFilter as SavedFilterExperience)
      ? (source.experienceFilter as SavedFilterExperience)
      : "all";
  const onlyFavorites = Boolean(source.onlyFavorites);
  const onlyPending = Boolean(source.onlyPending);
  const experienceFilter = rawExp === "visited_by_others" ? "all" : rawExp;

  const sortBy =
    typeof source.sortBy === "string" && VALID_SORT.has(source.sortBy as SavedFilterSortBy)
      ? (source.sortBy as SavedFilterSortBy)
      : "recent";

  const friendsFilterMode =
    typeof source.friendsFilterMode === "string" &&
    VALID_FRIENDS_MODE.has(source.friendsFilterMode as SavedFilterFriendsMode)
      ? (source.friendsFilterMode as SavedFilterFriendsMode)
      : "untried_or_pending";

  const rawRating = source.minRating;
  const minRating =
    typeof rawRating === "number" && Number.isFinite(rawRating) && rawRating > 0
      ? rawRating
      : null;

  const rawRadius = source.radiusKm;
  const radiusKm =
    typeof rawRadius === "number" && Number.isFinite(rawRadius) && rawRadius > 0
      ? rawRadius
      : null;

  return {
    textSearch:
      typeof source.textSearch === "string"
        ? source.textSearch.slice(0, MAX_SEARCH_TEXT_LENGTH)
        : "",
    selectedCountries: pickFirstStringList(source, ["selectedCountries", "countries", "country"]),
    selectedCities: pickFirstStringList(source, ["selectedCities", "cities", "city"]),
    selectedTowns: pickFirstStringList(source, ["selectedTowns", "towns", "town"]),
    selectedOccasions: pickFirstStringList(source, ["selectedOccasions", "occasions"]),
    selectedTags: pickFirstStringList(source, ["selectedTags", "tags"]),
    selectedDishes: pickFirstStringList(source, ["selectedDishes", "dishes"]),
    selectedPrices: pickFirstStringList(source, ["selectedPrices", "prices"]),
    minRating,
    experienceFilter,
    selectedFriendIds: cleanStringList(source.selectedFriendIds),
    friendsFilterMode,
    includeMeWithFriends: source.includeMeWithFriends !== false,
    onlyAddedByMe: Boolean(source.onlyAddedByMe),
    onlyGroupUntried: Boolean(source.onlyGroupUntried),
    onlyGroupGems: Boolean(source.onlyGroupGems),
    onlyFavorites,
    onlyPending,
    onlyWithDishes: Boolean(source.onlyWithDishes),
    selectedSpaceFilterIds: cleanStringList(source.selectedSpaceFilterIds),
    showClosedPlaces: Boolean(source.showClosedPlaces),
    radiusKm,
    sortBy,
  };
}

/**
 * Construye una descripción breve en lenguaje natural de lo que incluye un filtro guardado
 * (p. ej. "Granada · €€ · #tapas · Quiero ir").
 */
export function summarizeSavedFilterCriteria(
  raw: SavedFilterCriteria | null | undefined,
  opts?: {
    locale?: "es" | "en";
    occasionNamesById?: Record<string, string>;
  }
): string {
  const s = normalizeSavedFilterCriteria(raw);
  const isEn = opts?.locale === "en";
  const occMap = opts?.occasionNamesById ?? {};
  const parts: string[] = [];

  if (s.onlyPending || s.experienceFilter === "pending") {
    parts.push(isEn ? "Want to go" : "Quiero ir");
  } else if (s.onlyFavorites || s.experienceFilter === "favorite") {
    parts.push(isEn ? "Favorites" : "Favoritos");
  } else if (s.experienceFilter === "visited_by_me") {
    parts.push(isEn ? "Visited" : "Ya he ido");
  } else if (s.experienceFilter === "untried") {
    parts.push(isEn ? "Unexplored" : "Por descubrir");
  }

  const locationItems = [...s.selectedCities, ...s.selectedTowns, ...s.selectedCountries];
  if (locationItems.length > 0) {
    parts.push(
      locationItems.length > 2
        ? `${locationItems.slice(0, 2).join(", ")} +${locationItems.length - 2}`
        : locationItems.join(", ")
    );
  }

  if (s.selectedOccasions.length > 0) {
    const names = s.selectedOccasions.map((id) => occMap[id] || id);
    parts.push(names.length > 2 ? `${names.slice(0, 2).join(", ")} +${names.length - 2}` : names.join(", "));
  }

  if (s.selectedPrices.length > 0) {
    parts.push(s.selectedPrices.join(", "));
  }

  if (s.selectedTags.length > 0) {
    const tags = s.selectedTags.slice(0, 2).map((tg) => (tg.startsWith("#") ? tg : `#${tg}`));
    parts.push(s.selectedTags.length > 2 ? `${tags.join(" ")} +${s.selectedTags.length - 2}` : tags.join(" "));
  }

  if (s.selectedDishes.length > 0) {
    parts.push(
      s.selectedDishes.length > 1
        ? `${s.selectedDishes[0]} +${s.selectedDishes.length - 1}`
        : s.selectedDishes[0]
    );
  }

  if (s.minRating !== null) {
    parts.push(isEn ? `Rating ≥ ${s.minRating}` : `Nota ≥ ${s.minRating}`);
  }

  if (s.radiusKm !== null) {
    parts.push(isEn ? `Within ${s.radiusKm} km` : `A menos de ${s.radiusKm} km`);
  }

  if (s.onlyWithDishes) parts.push(isEn ? "With dishes" : "Con platos");
  if (s.onlyAddedByMe) parts.push(isEn ? "Added by me" : "Añadidos por mí");
  if (s.onlyGroupUntried) parts.push(isEn ? "New for group" : "Nuevo para el grupo");
  if (s.onlyGroupGems) parts.push(isEn ? "Group gems" : "Joyas del grupo");
  if (s.selectedFriendIds.length > 0) {
    parts.push(
      isEn
        ? `With ${s.selectedFriendIds.length} friend${s.selectedFriendIds.length === 1 ? "" : "s"}`
        : `Con ${s.selectedFriendIds.length} amigo${s.selectedFriendIds.length === 1 ? "" : "s"}`
    );
  }
  if (s.showClosedPlaces) parts.push(isEn ? "Incl. closed" : "Incl. cerrados");
  if (s.textSearch.trim()) parts.push(`«${s.textSearch.trim()}»`);

  if (parts.length === 0) {
    return isEn ? "All places" : "Todos los sitios";
  }
  return parts.join(" · ");
}
