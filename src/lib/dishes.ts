import { z } from "zod";

export interface PlaceDishItem {
  id: string;
  placeId: string;
  name: string;
  votesCount: number;
  votedByMe: boolean;
  createdById: string | null;
  authorName: string;
  createdAt: Date | string;
}

export const dishNameSchema = z
  .string()
  .trim()
  .min(2, "dish_too_short")
  .max(120, "dish_too_long");

/**
 * Normaliza el nombre de un plato para agrupar variantes equivalentes
 * (p. ej. "Croquetas de cecina" y "croquetas de   cecina" / acentos).
 */
export function normalizeDishName(rawName: string): string {
  return rawName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Ordena platos por número de votos descendente y fecha ascendente.
 */
export function sortDishesByVotes<T extends { votesCount: number; createdAt: Date | string; name: string }>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    if (b.votesCount !== a.votesCount) return b.votesCount - a.votesCount;
    const aTime = new Date(a.createdAt).getTime();
    const bTime = new Date(b.createdAt).getTime();
    if (aTime !== bTime) return aTime - bTime;
    return a.name.localeCompare(b.name);
  });
}
