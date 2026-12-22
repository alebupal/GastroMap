import type { SavedFilterItem } from "../../../../../src/lib/actions/saved-filters";
import type { SavedFilterCriteria } from "../../../../../src/lib/saved-filter-criteria";
import {
  getLocalSavedFilters,
  newLocalId,
  saveLocalSavedFilters,
} from "../../local/localStore";

export type { SavedFilterItem };

export async function createSavedFilterAction(
  name: string,
  criteria: SavedFilterCriteria
): Promise<{ success?: boolean; filter?: SavedFilterItem; error?: string }> {
  const clean = name.trim();
  if (!clean) return { error: "El nombre es obligatorio." };

  const created: SavedFilterItem = {
    id: newLocalId(),
    name: clean,
    icon: "filter_alt",
    criteria,
    createdAt: new Date(),
  };
  saveLocalSavedFilters([created, ...getLocalSavedFilters()]);
  return { success: true, filter: created };
}

export async function deleteSavedFilterAction(id: string) {
  saveLocalSavedFilters(getLocalSavedFilters().filter((f) => f.id !== id));
  return { success: true };
}
