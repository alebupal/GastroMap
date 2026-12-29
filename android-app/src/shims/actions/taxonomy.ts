import {
  getLocalOccasions,
  getLocalTags,
  newLocalId,
  saveLocalOccasions,
  saveLocalTags,
} from "../../local/localStore";

export async function createOccasionAction(name: string, icon = "🍽️") {
  const clean = name.trim();
  if (!clean) return { error: "El nombre es obligatorio." };
  const created = { id: newLocalId(), name: clean, icon };
  saveLocalOccasions([...getLocalOccasions(), created]);
  return { success: true, occasion: created };
}

export async function renameOccasionAction(id: string, name: string, icon?: string) {
  saveLocalOccasions(
    getLocalOccasions().map((o) =>
      o.id === id ? { ...o, name: name.trim() || o.name, icon: icon ?? o.icon } : o
    )
  );
  return { success: true };
}

export async function deleteOccasionAction(id: string) {
  saveLocalOccasions(getLocalOccasions().filter((o) => o.id !== id));
  return { success: true };
}

export async function createTagAction(name: string) {
  const clean = name.trim().replace(/^#/, "");
  if (!clean) return { error: "El nombre es obligatorio." };
  const created = { id: newLocalId(), name: clean };
  saveLocalTags([...getLocalTags(), created]);
  return { success: true, tag: created };
}

export async function renameTagAction(id: string, name: string) {
  const clean = name.trim().replace(/^#/, "");
  saveLocalTags(getLocalTags().map((t) => (t.id === id ? { ...t, name: clean || t.name } : t)));
  return { success: true };
}

export async function updateTagSynonymsAction(
  tagId: string,
  synonyms: string[]
): Promise<{ success?: boolean; synonyms?: string[]; error?: string }> {
  const cleanId = tagId.trim().toLowerCase().replace(/^#+/, "");
  const all = getLocalTags();
  const target = all.find((t) => t.id === tagId || t.name.toLowerCase() === cleanId);
  const baseName = (target?.name || cleanId).toLowerCase();
  const seen = new Set<string>([baseName]);
  const cleanSynonyms: string[] = [];
  for (const raw of Array.isArray(synonyms) ? synonyms : []) {
    const clean = String(raw || "")
      .trim()
      .toLowerCase()
      .replace(/^#+/, "")
      .slice(0, 50);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    cleanSynonyms.push(clean);
    if (cleanSynonyms.length >= 25) break;
  }
  saveLocalTags(
    all.map((t) =>
      t.id === tagId || t.name.toLowerCase() === cleanId
        ? { ...t, synonyms: cleanSynonyms }
        : t
    )
  );
  return { success: true, synonyms: cleanSynonyms };
}

export async function deleteTagAction(id: string) {
  saveLocalTags(getLocalTags().filter((t) => t.id !== id));
  return { success: true };
}

export async function deleteEmptyOccasionsAction() {
  return { success: true, deletedCount: 0 };
}
export async function deleteEmptyTagsAction() {
  return { success: true, deletedCount: 0 };
}
export async function deleteMultipleOccasionsAction() {
  return { success: true };
}
export async function deleteMultipleTagsAction() {
  return { success: true };
}
export async function mergeOccasionsAction() {
  return { success: true };
}
export async function mergeTagsAction() {
  return { success: true };
}
export async function mergeTagsBatchAction() {
  return { success: true };
}
