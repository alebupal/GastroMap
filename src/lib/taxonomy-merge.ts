export interface TaxonomyTagItem {
  id: string;
  name: string;
  placesCount: number;
}

export interface SimilarTagCluster {
  suggestedTarget: TaxonomyTagItem;
  sources: TaxonomyTagItem[];
  allTags: TaxonomyTagItem[];
}

/**
 * Normaliza una etiqueta eliminando `#`, tildes, espacios/guiones y plurales simples
 * para agrupar variantes como `#tapa`/`#tapas`, `#café`/`#cafes`, `#hamburguesa`/`#hamburguesas`.
 */
export function normalizeTagStem(rawName: string): string {
  const base = rawName
    .replace(/^#+/, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

  if (base.length >= 5 && base.endsWith("es")) {
    const prevChar = base[base.length - 3];
    if ("lnrdzjy".includes(prevChar)) {
      return base.slice(0, -2);
    }
  }
  if (base.length >= 4 && base.endsWith("s")) {
    return base.slice(0, -1);
  }
  return base;
}

function isOneEditAway(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a === b) return true;
  if (a.length < 6 || b.length < 6) return false;

  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
    } else {
      edits += 1;
      if (edits > 1) return false;
      if (a.length > b.length) i += 1;
      else if (b.length > a.length) j += 1;
      else {
        i += 1;
        j += 1;
      }
    }
  }
  if (i < a.length || j < b.length) edits += 1;
  return edits <= 1;
}

/**
 * Agrupa etiquetas potencialmente duplicadas o sinónimas (variantes con/sin tildes,
 * singular/plural o erratas de 1 carácter como `pescaito`/`pescadito`).
 */
export function findSimilarTagClusters(tagsList: TaxonomyTagItem[]): SimilarTagCluster[] {
  const items = [...tagsList].filter((t) => normalizeTagStem(t.name).length >= 2);
  const visited = new Set<string>();
  const clusters: SimilarTagCluster[] = [];

  for (let i = 0; i < items.length; i += 1) {
    const seed = items[i];
    if (visited.has(seed.id)) continue;

    const seedStem = normalizeTagStem(seed.name);
    const group: TaxonomyTagItem[] = [seed];
    visited.add(seed.id);

    for (let j = i + 1; j < items.length; j += 1) {
      const candidate = items[j];
      if (visited.has(candidate.id)) continue;
      const candStem = normalizeTagStem(candidate.name);
      if (seedStem === candStem || isOneEditAway(seedStem, candStem)) {
        group.push(candidate);
        visited.add(candidate.id);
      }
    }

    if (group.length >= 2) {
      const sorted = [...group].sort(
        (a, b) =>
          b.placesCount - a.placesCount ||
          a.name.length - b.name.length ||
          a.name.localeCompare(b.name)
      );
      clusters.push({
        suggestedTarget: sorted[0],
        sources: sorted.slice(1),
        allTags: sorted,
      });
    }
  }

  return clusters.sort(
    (a, b) => b.suggestedTarget.placesCount - a.suggestedTarget.placesCount
  );
}
