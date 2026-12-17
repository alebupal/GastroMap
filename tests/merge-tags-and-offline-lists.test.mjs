import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { registerHooks } from "node:module";

import { findSimilarTagClusters, normalizeTagStem } from "../src/lib/taxonomy-merge.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, "..");
const srcDir = path.join(rootDir, "src");

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const rel = specifier.slice(2);
      return nextResolve(pathToFileURL(path.join(srcDir, `${rel}.ts`)).href, context);
    }
    return nextResolve(specifier, context);
  },
});

const {
  saveOfflineListSnapshot,
  getOfflineListSnapshots,
  getOfflineListSnapshot,
  removeOfflineListSnapshot,
} = await import("../src/lib/offline-lists.ts");

test("normalizeTagStem y findSimilarTagClusters detectan plurales, tildes y variantes cercanas", () => {
  assert.equal(normalizeTagStem("#Tapas"), "tapa");
  assert.equal(normalizeTagStem("cafés"), "cafe");

  const clusters = findSimilarTagClusters([
    { id: "tapas", name: "tapas", placesCount: 12 },
    { id: "tapa", name: "tapa", placesCount: 2 },
    { id: "pescaito", name: "pescaito", placesCount: 6 },
    { id: "pescadito", name: "pescadito", placesCount: 1 },
    { id: "vinos", name: "vinos", placesCount: 8 },
  ]);

  assert.equal(clusters.length, 2);
  assert.equal(clusters[0].suggestedTarget.id, "tapas");
  assert.deepEqual(
    clusters[0].sources.map((s) => s.id),
    ["tapa"]
  );
  assert.equal(clusters[1].suggestedTarget.id, "pescaito");
  assert.deepEqual(
    clusters[1].sources.map((s) => s.id),
    ["pescadito"]
  );
});

test("offline-lists guarda, lee y elimina copias offline de listas en localStorage", () => {
  const store = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, v),
    },
  };

  const sampleList = {
    id: "list-1",
    name: "Ruta Lisboa",
    description: "Fin de semana",
    icon: "✈️",
    isPublic: false,
    isAuto: false,
    shareSlug: "ruta-lisboa",
    placesCount: 1,
    placeIds: ["p1"],
    canManage: true,
    groupId: null,
    filterCriteria: null,
    ownerId: "u1",
    ownerName: "Admin",
    createdAt: new Date("2026-12-10T10:00:00Z"),
    updatedAt: new Date("2026-12-10T10:00:00Z"),
  };
  const sampleItems = [
    {
      itemId: "i1",
      placeId: "p1",
      position: 0,
      dayLabel: "Día 1",
      note: "Ir temprano",
      name: "Pastéis de Belém",
      city: "Lisboa, Portugal",
      address: "Rua de Belém, 84",
      priceRange: "€",
      latitude: 38.6975,
      longitude: -9.2032,
      googleMapsUrl: "https://maps.google.com/?q=38.6975,-9.2032",
      notes: "Pasteles recién horneados",
      occasions: ["cafe"],
      tags: ["dulce"],
      isClosed: false,
    },
  ];

  saveOfflineListSnapshot(sampleList, sampleItems);
  const loaded = getOfflineListSnapshot("list-1");
  assert.ok(loaded);
  assert.equal(loaded.list.name, "Ruta Lisboa");
  assert.equal(loaded.items.length, 1);
  assert.equal(Object.keys(getOfflineListSnapshots()).length, 1);

  removeOfflineListSnapshot("list-1");
  assert.equal(getOfflineListSnapshot("list-1"), null);
  delete globalThis.window;
});

test("mergeTagsBatchAction y offline-lists están conectados en UI", () => {
  const taxonomyActions = fs.readFileSync(
    path.join(rootDir, "src/lib/actions/taxonomy.ts"),
    "utf8"
  );
  const taxonomyUi = fs.readFileSync(
    path.join(rootDir, "src/components/admin/TaxonomyManager.tsx"),
    "utf8"
  );
  const listsUi = fs.readFileSync(
    path.join(rootDir, "src/components/profile/ListsModal.tsx"),
    "utf8"
  );

  assert.match(taxonomyActions, /export async function mergeTagsBatchAction/);
  assert.match(taxonomyUi, /mergeTagsBatchAction/);
  assert.match(taxonomyUi, /findSimilarTagClusters/);
  assert.match(listsUi, /saveOfflineListSnapshot/);
  assert.match(listsUi, /precacheOfflineListRoutes/);
});
