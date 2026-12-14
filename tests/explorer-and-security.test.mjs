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

const { validateSavedFilterCriteria, MAX_FILTER_ITEMS } = await import(
  "../src/lib/saved-filter-criteria.ts"
);
const { buildSearchIndexMap, filterAndSortPlaces } = await import(
  "../src/lib/explorer-filters.ts"
);

function makePlace(overrides = {}) {
  return {
    id: "p1",
    name: "Restaurante Demo",
    city: "Granada",
    country: "España",
    address: "Calle Navas, 10, Granada",
    latitude: 37.176,
    longitude: -3.598,
    priceRange: "€€",
    notes: "Tapas clásicas",
    privateNotes: null,
    rating: 8,
    isFavorite: false,
    personalStatus: "none",
    isClosed: false,
    createdAt: new Date("2026-12-01T12:00:00Z"),
    createdById: "u1",
    createdByName: "Ana",
    createdByUsername: "ana",
    groupId: "g1",
    groupName: "Grupo Demo",
    occasions: ["tapear"],
    tags: ["tapas", "centro"],
    extraLocations: [],
    commentsTexts: [],
    commentAuthors: [],
    visitedUserIds: [],
    pendingUserIds: [],
    favoriteUserIds: [],
    highRatedUserIds: [],
    distanceMeters: null,
    ...overrides,
  };
}

test("Filtros guardados Zod: limita arrays y longitudes de texto sin perder criterios válidos", () => {
  const manyTags = Array.from({ length: MAX_FILTER_ITEMS + 20 }, (_, i) => `tag-${i}`);
  const longText = "a".repeat(500);
  const res = validateSavedFilterCriteria({
    textSearch: longText,
    selectedCountries: ["España"],
    selectedCities: ["Granada"],
    selectedTags: manyTags,
    minRating: 8,
  });

  assert.equal(res.success, true);
  if (res.success) {
    assert.equal(res.criteria.textSearch?.length, 200);
    assert.equal(res.criteria.selectedTags?.length, MAX_FILTER_ITEMS);
    assert.deepEqual(res.criteria.selectedCountries, ["España"]);
    assert.deepEqual(res.criteria.selectedCities, ["Granada"]);
    assert.equal(res.criteria.minRating, 8);
  }
});

test("filterAndSortPlaces: filtra por país, ciudad, sedes extra, nota mínima y ordena por rating", () => {
  const granada = makePlace({ id: "p-gr", name: "Bar Granada", rating: 9 });
  const madrid = makePlace({
    id: "p-mad",
    name: "Taberna Madrid",
    city: "Madrid",
    address: "Calle Mayor, 1, Madrid",
    rating: 7,
  });
  const cadenaConSedeEnGranada = makePlace({
    id: "p-chain",
    name: "Franquicia Sur",
    city: "Málaga",
    address: "Calle Larios, 5, Málaga",
    rating: 10,
    extraLocations: [
      {
        id: "loc-2",
        placeId: "p-chain",
        label: "Granada",
        city: "Granada",
        country: "España",
        address: "Calle Recogidas, 20, Granada",
        latitude: 37.172,
        longitude: -3.601,
        googleMapsUrl: null,
      },
    ],
  });

  const places = [granada, madrid, cadenaConSedeEnGranada];
  const searchIndexMap = buildSearchIndexMap(places);

  const filtered = filterAndSortPlaces({
    placesData: places,
    searchIndexMap,
    textSearch: "",
    selectedOccasions: [],
    selectedTags: [],
    selectedPrices: [],
    selectedCountries: ["España"],
    selectedCities: ["Granada"],
    selectedTowns: [],
    workspaceMode: "group",
    selectedSpaceFilterIds: [],
    experienceFilter: "all",
    minRating: 8,
    selectedFriendIds: [],
    friendsFilterMode: "untried_or_pending",
    includeMeWithFriends: true,
    onlyAddedByMe: false,
    onlyGroupUntried: false,
    showClosedPlaces: false,
    currentUserId: "u1",
    userLocation: null,
    customMapPoint: null,
    radiusKm: null,
    mapBoundsFilter: null,
    activeListPlaceIds: null,
    sortBy: "rating",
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
    ["p-chain", "p-gr"]
  );
});

test("Hardening CI, CSP Report-Only, aviso admin/admin y observabilidad configurados", () => {
  const branchesWf = fs.readFileSync(
    path.join(rootDir, ".github/workflows/docker-image-branches.yml"),
    "utf8"
  );
  const releasesWf = fs.readFileSync(
    path.join(rootDir, ".github/workflows/docker-image-releases.yml"),
    "utf8"
  );
  const nextCfg = fs.readFileSync(path.join(rootDir, "next.config.ts"), "utf8");
  const adminPage = fs.readFileSync(path.join(rootDir, "src/app/admin/page.tsx"), "utf8");
  const instrumentation = fs.readFileSync(
    path.join(rootDir, "src/instrumentation.ts"),
    "utf8"
  );

  assert.match(branchesWf, /npm run preflight/);
  assert.match(branchesWf, /needs:\s*preflight/);
  assert.match(releasesWf, /npm run preflight/);
  assert.match(releasesWf, /needs:\s*preflight/);
  assert.match(nextCfg, /Content-Security-Policy-Report-Only/);
  assert.match(adminPage, /hasDefaultAdminPassword/);
  assert.match(instrumentation, /onRequestError/);
});

test("filterAndSortPlaces combina Por descubrir (untried) con Quiero ir (onlyPending) y Favoritos (onlyFavorites)", () => {
  const sample = [
    makePlace({ id: "untried-pending", personalStatus: "pending", rating: null, isFavorite: true }),
    makePlace({ id: "untried-only", personalStatus: null, rating: null, isFavorite: false }),
    makePlace({ id: "visited-pending", personalStatus: "visited", rating: 8.5, isFavorite: true }),
  ];

  const base = {
    placesData: sample,
    searchIndexMap: buildSearchIndexMap(sample),
    textSearch: "",
    selectedOccasions: [],
    selectedTags: [],
    selectedPrices: [],
    selectedCountries: [],
    selectedCities: [],
    selectedTowns: [],
    workspaceMode: "group",
    selectedSpaceFilterIds: [],
    experienceFilter: "untried",
    onlyFavorites: false,
    onlyPending: true,
    minRating: null,
    selectedFriendIds: [],
    friendsFilterMode: "untried_or_pending",
    includeMeWithFriends: true,
    onlyAddedByMe: false,
    onlyGroupUntried: false,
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

  assert.deepEqual(
    filterAndSortPlaces(base).map((p) => p.id),
    ["untried-pending"]
  );
  assert.deepEqual(
    filterAndSortPlaces({ ...base, onlyFavorites: true }).map((p) => p.id),
    ["untried-pending"]
  );
});
