import {
  getLocalOccasions,
  getLocalPlaces,
  getLocalTags,
  newLocalId,
  saveLocalOccasions,
  saveLocalPlaces,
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

export async function deleteOccasionAction(id: string, replacementId?: string | null) {
  saveLocalOccasions(getLocalOccasions().filter((o) => o.id !== id));
  const places = getLocalPlaces();
  let changed = false;
  const nextPlaces = places.map((p) => {
    const curr = p.occasions || [];
    if (!curr.includes(id)) return p;
    changed = true;
    const mapped = curr.map((o) => (o === id ? replacementId || "" : o)).filter(Boolean);
    return { ...p, occasions: Array.from(new Set(mapped)) };
  });
  if (changed) saveLocalPlaces(nextPlaces);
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
  const clean = name.trim().replace(/^#/, "").toLowerCase();
  if (!clean) return { error: "El nombre es obligatorio." };
  const allTags = getLocalTags();
  const target = allTags.find((t) => t.id === id || t.name.toLowerCase() === id.toLowerCase());
  const oldLower = (target?.name || id).toLowerCase();
  saveLocalTags(allTags.map((t) => (t.id === id || t.name.toLowerCase() === oldLower ? { ...t, name: clean } : t)));
  const places = getLocalPlaces();
  let changed = false;
  const nextPlaces = places.map((p) => {
    const curr = p.tags || [];
    if (!curr.some((tg) => tg.toLowerCase() === oldLower)) return p;
    changed = true;
    return {
      ...p,
      tags: Array.from(new Set(curr.map((tg) => (tg.toLowerCase() === oldLower ? clean : tg)))),
    };
  });
  if (changed) saveLocalPlaces(nextPlaces);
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

export async function deleteTagAction(id: string, replacementTag?: string | null) {
  const allTags = getLocalTags();
  const target = allTags.find((t) => t.id === id || t.name.toLowerCase() === id.toLowerCase());
  const oldLower = (target?.name || id).toLowerCase();
  const repl = replacementTag?.trim().replace(/^#/, "").toLowerCase() || "";
  saveLocalTags(allTags.filter((t) => t.id !== id && t.name.toLowerCase() !== oldLower));
  const places = getLocalPlaces();
  let changed = false;
  const nextPlaces = places.map((p) => {
    const curr = p.tags || [];
    if (!curr.some((tg) => tg.toLowerCase() === oldLower)) return p;
    changed = true;
    const mapped = curr
      .map((tg) => (tg.toLowerCase() === oldLower ? repl : tg))
      .filter(Boolean);
    return { ...p, tags: Array.from(new Set(mapped)) };
  });
  if (changed) saveLocalPlaces(nextPlaces);
  return { success: true };
}

export async function deleteEmptyOccasionsAction() {
  const used = new Set<string>();
  for (const p of getLocalPlaces()) {
    for (const o of p.occasions || []) used.add(o);
  }
  const all = getLocalOccasions();
  const kept = all.filter((o) => used.has(o.id));
  saveLocalOccasions(kept);
  return { success: true, deletedCount: all.length - kept.length };
}

export async function deleteEmptyTagsAction() {
  const used = new Set<string>();
  for (const p of getLocalPlaces()) {
    for (const tg of p.tags || []) used.add(tg.toLowerCase());
  }
  const all = getLocalTags();
  const kept = all.filter((t) => used.has(t.name.toLowerCase()));
  saveLocalTags(kept);
  return { success: true, deletedCount: all.length - kept.length };
}

export async function deleteMultipleOccasionsAction(ids: string[]) {
  const drop = new Set(ids);
  saveLocalOccasions(getLocalOccasions().filter((o) => !drop.has(o.id)));
  saveLocalPlaces(
    getLocalPlaces().map((p) => ({
      ...p,
      occasions: (p.occasions || []).filter((o) => !drop.has(o)),
    }))
  );
  return { success: true };
}

export async function deleteMultipleTagsAction(ids: string[]) {
  const drop = new Set(ids.map((x) => x.toLowerCase()));
  const removedNames = new Set<string>(drop);
  for (const t of getLocalTags()) {
    if (drop.has(t.id.toLowerCase()) || drop.has(t.name.toLowerCase())) {
      removedNames.add(t.name.toLowerCase());
    }
  }
  saveLocalTags(
    getLocalTags().filter((t) => !drop.has(t.id.toLowerCase()) && !drop.has(t.name.toLowerCase()))
  );
  saveLocalPlaces(
    getLocalPlaces().map((p) => ({
      ...p,
      tags: (p.tags || []).filter((tg) => !removedNames.has(tg.toLowerCase())),
    }))
  );
  return { success: true };
}

export async function mergeOccasionsAction(sourceId: string, targetId: string) {
  return deleteOccasionAction(sourceId, targetId);
}

export async function mergeTagsAction(sourceTag: string, targetTag: string) {
  return deleteTagAction(sourceTag, targetTag);
}

export async function mergeTagsBatchAction(sources: string[], targetTag: string) {
  for (const s of sources) {
    await deleteTagAction(s, targetTag);
  }
  return { success: true };
}
