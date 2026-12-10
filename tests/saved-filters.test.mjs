import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, "..");

const {
  buildSavedFilterCriteria,
  normalizeSavedFilterCriteria,
} = await import("../src/lib/saved-filter-criteria.ts");

test("Filtros guardados: buildSavedFilterCriteria conserva país y ciudad cuando solo están seleccionados España y Granada", () => {
  const criteria = buildSavedFilterCriteria({
    textSearch: "  ",
    selectedCountries: ["España"],
    selectedCities: ["Granada"],
    selectedTowns: [],
    selectedOccasions: [],
    selectedTags: [],
    selectedPrices: [],
    minRating: null,
    experienceFilter: "all",
    selectedFriendIds: [],
    friendsFilterMode: "untried_or_pending",
    includeMeWithFriends: true,
    onlyAddedByMe: false,
    onlyGroupUntried: false,
    selectedSpaceFilterIds: [],
    showClosedPlaces: false,
    radiusKm: null,
    sortBy: "recent",
  });

  assert.deepEqual(criteria, {
    selectedCountries: ["España"],
    selectedCities: ["Granada"],
  });

  const restored = normalizeSavedFilterCriteria(criteria);
  assert.deepEqual(restored.selectedCountries, ["España"]);
  assert.deepEqual(restored.selectedCities, ["Granada"]);
  assert.deepEqual(restored.selectedTowns, []);
  assert.equal(restored.experienceFilter, "all");
  assert.equal(restored.sortBy, "recent");
  assert.equal(restored.includeMeWithFriends, true);
});

test("Filtros guardados: normalizeSavedFilterCriteria restaura todos los criterios y alias heredados", () => {
  const full = buildSavedFilterCriteria({
    textSearch: "tapas centro",
    selectedCountries: ["España"],
    selectedCities: ["Granada"],
    selectedTowns: ["La Zubia"],
    selectedOccasions: ["tapear"],
    selectedTags: ["hamburguesas"],
    selectedPrices: ["20-30 €"],
    minRating: 8,
    experienceFilter: "pending",
    selectedFriendIds: ["u-1", "u-2"],
    friendsFilterMode: "pending_all",
    includeMeWithFriends: false,
    onlyAddedByMe: true,
    onlyGroupUntried: true,
    selectedSpaceFilterIds: ["personal", "g-1"],
    showClosedPlaces: true,
    radiusKm: 3,
    sortBy: "rating",
  });

  const restoredFull = normalizeSavedFilterCriteria(full);
  assert.equal(restoredFull.textSearch, "tapas centro");
  assert.deepEqual(restoredFull.selectedCountries, ["España"]);
  assert.deepEqual(restoredFull.selectedCities, ["Granada"]);
  assert.deepEqual(restoredFull.selectedTowns, ["La Zubia"]);
  assert.deepEqual(restoredFull.selectedOccasions, ["tapear"]);
  assert.deepEqual(restoredFull.selectedTags, ["hamburguesas"]);
  assert.deepEqual(restoredFull.selectedPrices, ["20-30 €"]);
  assert.equal(restoredFull.minRating, 8);
  assert.equal(restoredFull.experienceFilter, "pending");
  assert.deepEqual(restoredFull.selectedFriendIds, ["u-1", "u-2"]);
  assert.equal(restoredFull.friendsFilterMode, "pending_all");
  assert.equal(restoredFull.includeMeWithFriends, false);
  assert.equal(restoredFull.onlyAddedByMe, true);
  assert.equal(restoredFull.onlyGroupUntried, true);
  assert.deepEqual(restoredFull.selectedSpaceFilterIds, ["personal", "g-1"]);
  assert.equal(restoredFull.showClosedPlaces, true);
  assert.equal(restoredFull.radiusKm, 3);
  assert.equal(restoredFull.sortBy, "rating");

  const legacy = normalizeSavedFilterCriteria({
    prices: ["€"],
    occasions: ["tapear"],
    country: "España",
    city: "Granada",
    experienceFilter: "visited_by_others",
  });
  assert.deepEqual(legacy.selectedPrices, ["€"]);
  assert.deepEqual(legacy.selectedOccasions, ["tapear"]);
  assert.deepEqual(legacy.selectedCountries, ["España"]);
  assert.deepEqual(legacy.selectedCities, ["Granada"]);
  assert.equal(legacy.experienceFilter, "all");
});

test("Filtros guardados: PlacesExplorer y createSavedFilterAction usan buildSavedFilterCriteria y normalizeSavedFilterCriteria", () => {
  const explorerSrc = fs.readFileSync(
    path.join(rootDir, "src/components/places/PlacesExplorer.tsx"),
    "utf8"
  );
  const actionSrc = fs.readFileSync(
    path.join(rootDir, "src/lib/actions/saved-filters.ts"),
    "utf8"
  );

  assert.match(explorerSrc, /buildSavedFilterCriteria\(\{/);
  assert.match(explorerSrc, /normalizeSavedFilterCriteria\(item\.criteria\)/);
  assert.match(explorerSrc, /setSelectedCountries\(next\.selectedCountries\)/);
  assert.match(explorerSrc, /setSelectedCities\(next\.selectedCities\)/);
  assert.match(explorerSrc, /setSelectedTowns\(next\.selectedTowns\)/);
  assert.match(actionSrc, /buildSavedFilterCriteria\(normalizeSavedFilterCriteria\(criteria\)\)/);
});
