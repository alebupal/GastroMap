import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { registerHooks } from "node:module";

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

const { getTimeBasedOccasionIds, countGroupGems } = await import(
  "../src/lib/smart-presets.ts"
);
const { parseFreeformPlacesText } = await import("../src/lib/whatsapp-import.ts");
const { filterAndSortPlaces, buildSearchIndexMap } = await import(
  "../src/lib/explorer-filters.ts"
);

test("getTimeBasedOccasionIds selecciona categorías acordes a mañana, mediodía y noche", () => {
  const occasions = [
    { id: "desayuno", name: "Desayuno / Café" },
    { id: "tapear", name: "Tapear" },
    { id: "comer", name: "Comer / Cenar" },
    { id: "copas", name: "Copas" },
  ];

  assert.deepEqual(getTimeBasedOccasionIds(9, occasions), ["desayuno"]);
  assert.deepEqual(getTimeBasedOccasionIds(13, occasions), ["tapear", "comer"]);
  assert.deepEqual(getTimeBasedOccasionIds(22, occasions), ["tapear", "comer", "copas"]);
});

test("countGroupGems y filterAndSortPlaces destacan joyas 8+ de otros miembros que no probaste", () => {
  const base = {
    city: "Granada",
    country: "España",
    address: "Centro",
    latitude: 37.17,
    longitude: -3.59,
    priceRange: "€€",
    notes: null,
    privateNotes: null,
    isFavorite: false,
    isClosed: false,
    createdAt: new Date("2026-12-01T12:00:00Z"),
    createdById: "u2",
    createdByName: "Ana",
    createdByUsername: "ana",
    groupId: "g1",
    groupName: "Grupo",
    occasions: ["tapear"],
    tags: [],
    extraLocations: [],
    commentsTexts: [],
    commentAuthors: [],
    visitedUserIds: ["u2"],
    pendingUserIds: [],
    favoriteUserIds: [],
    distanceMeters: null,
  };

  const places = [
    { ...base, id: "gem", name: "Joya Oculta", personalStatus: "none", rating: null, highRatedUserIds: ["u2"] },
    { ...base, id: "mine", name: "Ya Fui", personalStatus: "visited", rating: 9, highRatedUserIds: ["u1", "u2"] },
    { ...base, id: "avg", name: "Normalito", personalStatus: "none", rating: null, highRatedUserIds: [] },
  ];

  assert.equal(countGroupGems(places, "u1"), 1);

  const filtered = filterAndSortPlaces({
    placesData: places,
    searchIndexMap: buildSearchIndexMap(places),
    textSearch: "",
    selectedOccasions: [],
    selectedTags: [],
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
    onlyGroupGems: true,
    showClosedPlaces: false,
    currentUserId: "u1",
    userLocation: null,
    customMapPoint: null,
    radiusKm: null,
    mapBoundsFilter: null,
    activeListPlaceIds: null,
    sortBy: "recent",
    tasteProfile: {
      occasionWeights: new Map(),
      tagWeights: new Map(),
      priceWeights: new Map(),
      cityWeights: new Map(),
      sampleSize: 0,
    },
  });

  assert.deepEqual(
    filtered.map((p) => p.id),
    ["gem"]
  );
});

test("parseFreeformPlacesText extrae enlaces de Maps, coordenadas y listas de WhatsApp con ciudad", () => {
  const sample = `
[11/12, 08:15] Ana: - Bar Los Diamantes (Granada): pedir fritura
* Casa Julio - Madrid
👉 https://maps.app.goo.gl/AbCdEf123
40.4168, -3.7038
  `;
  const parsed = parseFreeformPlacesText(sample);
  assert.deepEqual(parsed.linkTokens, [
    "https://maps.app.goo.gl/AbCdEf123",
    "40.4168,-3.7038",
  ]);
  assert.equal(parsed.textItems.length, 2);
  assert.deepEqual(parsed.textItems[0], {
    name: "Bar Los Diamantes",
    city: "Granada",
    notes: "pedir fritura",
    priceRange: "€€",
  });
  assert.deepEqual(parsed.textItems[1], {
    name: "Casa Julio",
    city: "Madrid",
    notes: undefined,
    priceRange: "€€",
  });
});
