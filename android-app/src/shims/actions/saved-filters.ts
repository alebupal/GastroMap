import type { SavedFilterItem } from "../../../../src/lib/actions/saved-filters";
import {
  validateSavedFilterCriteria,
  type SavedFilterCriteria,
} from "../../../../src/lib/saved-filter-criteria";
import {
  getLocalSavedFilters,
  newLocalId,
  saveLocalSavedFilters,
} from "../../local/localStore";

export type { SavedFilterItem };

export async function getSavedFiltersAction(): Promise<SavedFilterItem[]> {
  return getLocalSavedFilters();
}

export async function createSavedFilterAction(
  name: string,
  criteria: SavedFilterCriteria
): Promise<{ success?: boolean; filter?: SavedFilterItem; error?: string }> {
  const clean = name.trim();
  if (clean.length < 2) return { error: "El nombre debe tener al menos 2 caracteres." };
  const validated = validateSavedFilterCriteria(criteria);
  if (!validated.success) {
    return { error: "Criterios de filtro no válidos." };
  }

  const created: SavedFilterItem = {
    id: newLocalId(),
    name: clean.slice(0, 60),
    criteria: validated.criteria,
    createdAt: new Date(),
  };
  saveLocalSavedFilters([created, ...getLocalSavedFilters()]);
  return { success: true, filter: created };
}

export async function deleteSavedFilterAction(id: string) {
  saveLocalSavedFilters(getLocalSavedFilters().filter((f) => f.id !== id));
  return { success: true };
}
