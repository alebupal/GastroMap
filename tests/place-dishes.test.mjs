import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { registerHooks } from "node:module";

import {
  dishNameSchema,
  normalizeDishName,
  sortDishesByVotes,
} from "../src/lib/dishes.ts";
import { validateSavedFilterCriteria } from "../src/lib/saved-filter-criteria.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, "..");
const srcDir = path.join(rootDir, "src");

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const rel = specifier.slice(2);
      const target = rel.endsWith(".json")
        ? path.join(srcDir, rel)
        : path.join(srcDir, `${rel}.ts`);
      return nextResolve(pathToFileURL(target).href, context);
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith(".json")) {
      return {
        format: "json",
        shortCircuit: true,
        source: fs.readFileSync(fileURLToPath(url), "utf8"),
      };
    }
    return nextLoad(url, context);
  },
});

const { buildSearchIndexMap, filterAndSortPlaces } = await import(
  "../src/lib/explorer-filters.ts"
);

test("normalizeDishName agrupa variantes con tildes, mayúsculas y espacios", () => {
  assert.equal(normalizeDishName("  Croquetas   de Cecina "), "croquetas de cecina");
  assert.equal(normalizeDishName("Tarta de Queso"), "tarta de queso");
  assert.equal(normalizeDishName("Jamón Ibérico"), "jamon iberico");
});

test("dishNameSchema valida longitud mínima y máxima", () => {
  assert.equal(dishNameSchema.safeParse("A").success, false);
  assert.equal(dishNameSchema.safeParse("   ").success, false);
  assert.equal(dishNameSchema.safeParse("X".repeat(121)).success, false);
  assert.equal(dishNameSchema.safeParse("Croquetas de cecina").success, true);
});

test("sortDishesByVotes ordena por votos descendente y fecha ascendente en empates", () => {
  const sorted = sortDishesByVotes([
    { name: "Tarta de queso", votesCount: 2, createdAt: "2026-12-01T10:00:00Z" },
    { name: "Croquetas de cecina", votesCount: 5, createdAt: "2026-12-02T10:00:00Z" },
    { name: "Bravas", votesCount: 2, createdAt: "2026-11-30T10:00:00Z" },
  ]);

  assert.deepEqual(
    sorted.map((d) => d.name),
    ["Croquetas de cecina", "Bravas", "Tarta de queso"]
  );
});

test("Esquema, migración 0022 y backup incluyen place_dishes y place_dish_votes", () => {
  const schema = fs.readFileSync(path.join(rootDir, "src/db/schema.ts"), "utf8");
  const migration = fs.readFileSync(path.join(rootDir, "drizzle/0022_place_dishes.sql"), "utf8");
  const backup = fs.readFileSync(path.join(rootDir, "src/app/api/admin/backup/route.ts"), "utf8");

  assert.match(schema, /export const placeDishes = pgTable/);
  assert.match(schema, /export const placeDishVotes = pgTable/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS "place_dishes"/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS "place_dish_votes"/);
  assert.match(backup, /"place_dishes"/);
  assert.match(backup, /"place_dish_votes"/);
});

test("filterAndSortPlaces y buildSearchIndexMap filtran y buscan por platos estrella", () => {
  const samplePlaces = [
    {
      id: "p1",
      name: "Taberna del Centro",
      city: "Madrid, España",
      address: "Calle Mayor, 18",
      priceRange: "€",
      notes: "Tapas",
      occasions: ["tapear"],
      tags: ["tapas"],
      createdById: "u1",
      createdByName: "Admin",
      groupId: "g1",
      isClosed: false,
      createdAt: new Date("2026-12-01T10:00:00Z"),
      dishes: [
        { id: "d1", name: "Croquetas de jamón ibérico", normalizedName: "croquetas de jamon iberico", votesCount: 5 },
      ],
    },
    {
      id: "p2",
      name: "Café del Jardín",
      city: "Barcelona, España",
      address: "Rambla, 64",
      priceRange: "€",
      notes: "Café",
      occasions: ["cafe"],
      tags: ["cafe"],
      createdById: "u1",
      createdByName: "Admin",
      groupId: "g1",
      isClosed: false,
      createdAt: new Date("2026-12-02T10:00:00Z"),
      dishes: [],
    },
  ];

  const searchIndexMap = buildSearchIndexMap(samplePlaces);
  const baseParams = {
    placesData: samplePlaces,
    searchIndexMap,
    textSearch: "",
    selectedOccasions: [],
    selectedTags: [],
    selectedDishes: [],
    selectedPrices: [],
    selectedCountries: [],
    selectedCities: [],
    selectedTowns: [],
    workspaceMode: "group",
    selectedSpaceFilterIds: [],
    experienceFilter: "all",
    minRating: null,
    selectedFriendIds: [],
    friendsFilterMode: "untried_or_pending",
    includeMeWithFriends: true,
    onlyAddedByMe: false,
    onlyGroupUntried: false,
    onlyGroupGems: false,
    onlyWithDishes: false,
    showClosedPlaces: true,
    currentUserId: "u1",
    userLocation: null,
    customMapPoint: null,
    radiusKm: null,
    mapBoundsFilter: null,
    activeListPlaceIds: null,
    sortBy: "recent",
    tasteProfile: { topOccasions: [], topTags: [], preferredPrice: null, ratedCount: 0 },
  };

  assert.equal(
    filterAndSortPlaces({ ...baseParams, textSearch: "croquetas" }).map((p) => p.id).join(","),
    "p1"
  );
  assert.equal(
    filterAndSortPlaces({ ...baseParams, onlyWithDishes: true }).map((p) => p.id).join(","),
    "p1"
  );
  assert.equal(
    filterAndSortPlaces({ ...baseParams, selectedDishes: ["croquetas de jamon iberico"] })
      .map((p) => p.id)
      .join(","),
    "p1"
  );

  const saved = validateSavedFilterCriteria({
    onlyWithDishes: true,
    selectedDishes: ["croquetas de jamon iberico"],
  });
  assert.equal(saved.success, true);
  if (saved.success) {
    assert.equal(saved.criteria.onlyWithDishes, true);
    assert.deepEqual(saved.criteria.selectedDishes, ["croquetas de jamon iberico"]);
  }
});
