import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const mapsSrc = fs.readFileSync(new URL("../src/lib/maps.ts", import.meta.url), "utf8");
const identitySrc = fs.readFileSync(new URL("../src/lib/place-identity.ts", import.meta.url), "utf8");

test("Validación de enlaces Maps y generación de enlace efectivo por coordenadas", () => {
  assert.ok(mapsSrc.includes("export function isValidGoogleMapsUrl"));
  assert.ok(mapsSrc.includes("export function getMapsHref"));
  assert.ok(mapsSrc.includes("export function getGoogleSearchHref"));
  assert.ok(mapsSrc.includes("maps.app.goo.gl"));
  assert.ok(mapsSrc.includes("https://www.google.com/maps/search/?api=1&query="));
});

test("Identidad de locales y sufijo de copia: funciones puras presentes", () => {
  assert.ok(identitySrc.includes("export function normalizeMapsUrlKey"));
  assert.ok(identitySrc.includes("export function normalizePlaceName"));
  assert.ok(identitySrc.includes("export function matchPlaceIdentity"));
  assert.ok(identitySrc.includes("export function buildCopyName"));
  assert.ok(identitySrc.includes("(copia)"));
});

test("Seguridad anti-SSRF en resolución de Google Maps", () => {
  assert.ok(mapsSrc.includes("function isPrivateOrLocalHostname"));
  assert.ok(mapsSrc.includes("function getSafeGoogleMapsFetchUrl"));
  assert.ok(mapsSrc.includes("function fetchGoogleMapsWithSafeRedirects"));
  assert.ok(mapsSrc.includes('redirect: "manual"'));
  assert.ok(mapsSrc.includes("169"));
  assert.ok(mapsSrc.includes("127"));
});

test("Identidad de locales: detecta duplicados por distancia ampliada, dirección y ciudad, sin falsos positivos lejanos", async () => {
  const {
    matchPlaceIdentity,
    findDuplicateGroupsInSpace,
    normalizeAddressKey,
    normalizeCityKey,
    areAddressesClearlyDifferent,
  } = await import("../src/lib/place-identity.ts");

  assert.equal(normalizeCityKey("Colomera, España"), "colomera");
  assert.equal(normalizeAddressKey("Av. Virgen de la Cabeza, 2A"), "virgen de la cabeza 2a");
  assert.equal(normalizeAddressKey("Avenida Virgen de la Cabeza 2A"), "virgen de la cabeza 2a");

  assert.equal(
    areAddressesClearlyDifferent(
      "C. Acera del Darro, 82, Centro, 18005 Granada",
      "C. Capuchinas, 18, Centro, 18001 Granada",
      "Granada, España",
      "Granada, España"
    ),
    true
  );
  assert.equal(
    areAddressesClearlyDifferent(
      "Av. Virgen de la Cabeza, 2A, 18564 Colomera",
      "Avenida Virgen de la Cabeza 2A",
      "Colomera, España",
      "Colomera"
    ),
    false
  );
  assert.equal(
    areAddressesClearlyDifferent("Granada, España", "C. Capuchinas, 18", "Granada, España", "Granada"),
    false
  );

  // 1) Caso real Colomera (~240 m de desfase entre coordenadas de Google y OSM)
  const colomeraReason = matchPlaceIdentity(
    {
      name: "Restaurante La bolera",
      city: "Colomera, España",
      address: "Av. Virgen de la Cabeza, 2A, 18564 Colomera",
      latitude: 37.37,
      longitude: -3.713,
    },
    {
      id: "old-id",
      name: "Restaurante La bolera",
      city: "Colomera",
      address: "Av. Virgen de la Cabeza, 2A, 18564 Colomera",
      latitude: 37.372,
      longitude: -3.714,
    }
  );
  assert.equal(colomeraReason, "name_and_distance");

  // 2) Mismo restaurante en dos calles distintas de Granada (Capital Burger y Bar Aliatar) -> NO es duplicado
  const capitalBurgerMatch = matchPlaceIdentity(
    {
      name: "Capital Burger",
      city: "Granada, España",
      address: "C. Acera del Darro, 82, Centro, 18005 Granada",
      latitude: 37.1715,
      longitude: -3.5979,
    },
    {
      id: "cb-2",
      name: "Capital Burger",
      city: "Granada, España",
      address: "C. Capuchinas, 18, Centro, 18001 Granada",
      latitude: 37.1771,
      longitude: -3.5993,
    }
  );
  assert.equal(capitalBurgerMatch, null);

  const aliatarMatch = matchPlaceIdentity(
    {
      name: "Bar Aliatar",
      city: "Granada, España",
      address: "C. San Sebastián, 4, Centro, 18001 Granada",
      latitude: 37.1742,
      longitude: -3.5995,
    },
    {
      id: "al-2",
      name: "Bar Aliatar",
      city: "Granada, España",
      address: "C. San Antón, 28, Centro, 18005 Granada",
      latitude: 37.1714,
      longitude: -3.599,
    }
  );
  assert.equal(aliatarMatch, null);

  // 3) Mismo nombre y misma dirección normalizada sin coordenadas
  const addrReason = matchPlaceIdentity(
    {
      name: "La Bolera",
      address: "Avenida Virgen de la Cabeza 2A",
      latitude: null,
      longitude: null,
    },
    {
      id: "old-id",
      name: "Restaurante La bolera",
      address: "Av. Virgen de la Cabeza, 2A",
      latitude: null,
      longitude: null,
    }
  );
  assert.equal(addrReason, "name_and_address");

  // 3) Mismo nombre exacto y misma ciudad (uno con sufijo país y otro sin él) a ~900 m
  const cityReason = matchPlaceIdentity(
    {
      name: "Restaurante La bolera",
      city: "Colomera, España",
      address: null,
      latitude: 37.37,
      longitude: -3.713,
    },
    {
      id: "old-id",
      name: "Restaurante La bolera",
      city: "Colomera",
      address: null,
      latitude: 37.378,
      longitude: -3.713,
    }
  );
  assert.equal(cityReason, "name_and_city");

  // 4) Franquicia en distinta zona (~6 km) y distinta calle en Madrid -> NO es duplicado
  const distantReason = matchPlaceIdentity(
    {
      name: "La Tagliatella",
      city: "Madrid, España",
      address: "Calle de Alcalá, 120",
      latitude: 40.425,
      longitude: -3.675,
    },
    {
      id: "other-id",
      name: "La Tagliatella",
      city: "Madrid",
      address: "Paseo de la Castellana, 250",
      latitude: 40.478,
      longitude: -3.686,
    }
  );
  assert.equal(distantReason, null);

  // 5) findDuplicateGroupsInSpace detecta pares dentro del mismo espacio y aísla otros espacios
  const grouped = findDuplicateGroupsInSpace([
    {
      id: "p1",
      groupId: "g1",
      createdById: "u1",
      name: "Restaurante La bolera",
      city: "Colomera",
      address: "Av. Virgen de la Cabeza, 2A",
      latitude: 37.372,
      longitude: -3.714,
    },
    {
      id: "p2",
      groupId: "g1",
      createdById: "u2",
      name: "Restaurante La bolera",
      city: "Colomera, España",
      address: "Av. Virgen de la Cabeza, 2A",
      latitude: 37.37,
      longitude: -3.713,
    },
    {
      id: "p3",
      groupId: "g2",
      createdById: "u1",
      name: "Restaurante La bolera",
      city: "Colomera",
      address: "Av. Virgen de la Cabeza, 2A",
      latitude: 37.372,
      longitude: -3.714,
    },
    {
      id: "pers1",
      groupId: null,
      createdById: "u1",
      name: "Bar Pepe",
      city: "Granada",
      address: "Calle Elvira, 1",
      latitude: 37.178,
      longitude: -3.599,
    },
    {
      id: "pers2",
      groupId: null,
      createdById: "u2",
      name: "Bar Pepe",
      city: "Granada",
      address: "Calle Elvira, 1",
      latitude: 37.178,
      longitude: -3.599,
    },
  ]);

  assert.equal(grouped.get("p1")?.length, 1);
  assert.equal(grouped.get("p1")?.[0].place.id, "p2");
  assert.equal(grouped.get("p2")?.length, 1);
  assert.equal(grouped.get("p2")?.[0].place.id, "p1");
  assert.equal(grouped.has("p3"), false);
  assert.equal(grouped.has("pers1"), false);
  assert.equal(grouped.has("pers2"), false);
});

test("Prevención de duplicados en servidor y Salud de datos: flujo presente", () => {
  const actionsSrc = fs.readFileSync(
    new URL("../src/lib/actions/places.ts", import.meta.url),
    "utf8"
  ) + "\n" + fs.readFileSync(
    new URL("../src/lib/actions/places/duplicates.ts", import.meta.url),
    "utf8"
  );
  assert.ok(actionsSrc.includes('formData.get("confirmDuplicate") === "1"'));
  assert.ok(actionsSrc.includes("duplicateBlocked: true"));

  const formSrc = fs.readFileSync(
    new URL("../src/components/places/NewPlaceForm.tsx", import.meta.url),
    "utf8"
  );
  assert.ok(formSrc.includes("duplicate_save_anyway"));
  assert.ok(formSrc.includes('formData.set("confirmDuplicate", "1")'));

  const healthSrc = fs.readFileSync(
    new URL("../src/components/admin/DataHealthPanel.tsx", import.meta.url),
    "utf8"
  );
  assert.ok(healthSrc.includes('"duplicates"'));
  assert.ok(healthSrc.includes("onRequestMerge"));
});

test("Agrupación de sucursales por mismo nombre: detección, deduplicación de sedes y esquema", async () => {
  const {
    findSameNameCandidatesInSpace,
    hasSameNormalizedPlaceName,
    isLocationAlreadyPresent,
  } = await import("../src/lib/place-identity.ts");

  // 1) Mismo nombre normalizado incluso con prefijo o nombre base de sucursal
  assert.equal(hasSameNormalizedPlaceName("La Tagliatella", "Restaurante La Tagliatella"), true);
  assert.equal(hasSameNormalizedPlaceName("Casa Paco", "Casa Pepe"), false);

  // Casos reales de sucursales con zona/separador
  assert.equal(
    hasSameNormalizedPlaceName(
      "Mostaza Green Burger (Granada - Centro)",
      "Mostaza Green Burger (Granada - La Zubia)"
    ),
    true
  );
  assert.equal(
    hasSameNormalizedPlaceName(
      "Mostaza Green Burger (Granada - Centro)",
      "Mostaza Green Burger (Granada - Zona Norte)"
    ),
    true
  );
  assert.equal(
    hasSameNormalizedPlaceName(
      "Los Manueles | Reyes Católicos",
      "Los Manueles Monjas del Carmen"
    ),
    true
  );
  assert.equal(
    hasSameNormalizedPlaceName(
      "Los Manueles Monjas del Carmen",
      "Los Manueles Catedral | Restaurante en el Centro"
    ),
    true
  );
  assert.equal(hasSameNormalizedPlaceName("Bar Aliatar", "Bar Aliatar Caleta"), true);
  assert.equal(hasSameNormalizedPlaceName("KFC", "KFC Nevada"), true);
  assert.equal(hasSameNormalizedPlaceName("Burger King Centro", "Burger King Nevada"), true);

  // Casos negativos para evitar falsos positivos genéricos
  assert.equal(hasSameNormalizedPlaceName("El Rincón de María", "El Rincón de Pepe"), false);
  assert.equal(hasSameNormalizedPlaceName("Asador Castilla", "Asador Extremadura"), false);
  assert.equal(hasSameNormalizedPlaceName("Bar San Miguel", "Bar San Francisco"), false);
  assert.equal(hasSameNormalizedPlaceName("Sushi Bar Tokyo", "Sushi Bar Kyoto"), false);
  assert.equal(hasSameNormalizedPlaceName("Casa Juan", "Casa Juan Carlos"), false);

  // 2) findSameNameCandidatesInSpace detecta sucursales en distintas calles o ciudades
  const sameName = findSameNameCandidatesInSpace([
    {
      id: "s1",
      groupId: "g1",
      createdById: "u1",
      name: "La Tagliatella",
      city: "Madrid",
      address: "Calle de Alcalá, 120",
      latitude: 40.425,
      longitude: -3.675,
    },
    {
      id: "s2",
      groupId: "g1",
      createdById: "u2",
      name: "La Tagliatella",
      city: "Madrid",
      address: "Paseo de la Castellana, 250",
      latitude: 40.478,
      longitude: -3.686,
    },
    {
      id: "s3",
      groupId: "g2",
      createdById: "u1",
      name: "La Tagliatella",
      city: "Barcelona",
      address: "Diagonal, 400",
      latitude: 41.396,
      longitude: 2.159,
    },
  ]);
  assert.equal(sameName.get("s1")?.length, 1);
  assert.equal(sameName.get("s1")?.[0].place.id, "s2");
  assert.equal(sameName.get("s1")?.[0].reason, "same_name");
  assert.equal(sameName.has("s3"), false);

  // 3) isLocationAlreadyPresent evita registrar la misma sucursal dos veces
  const existingLocs = [
    {
      address: "Calle de Alcalá, 120",
      city: "Madrid",
      latitude: 40.425,
      longitude: -3.675,
    },
  ];
  assert.equal(
    isLocationAlreadyPresent(existingLocs, {
      address: "Calle Alcalá 120",
      city: "Madrid, España",
      latitude: 40.4251,
      longitude: -3.675,
    }),
    true
  );
  assert.equal(
    isLocationAlreadyPresent(existingLocs, {
      address: "Paseo de la Castellana, 250",
      city: "Madrid",
      latitude: 40.478,
      longitude: -3.686,
    }),
    false
  );

  // 4) Comprobación de esquema, migración, backup y acciones de agrupación
  const schemaSrc = fs.readFileSync(new URL("../src/db/schema.ts", import.meta.url), "utf8");
  const migrationSrc = fs.readFileSync(
    new URL("../drizzle/0019_place_locations.sql", import.meta.url),
    "utf8"
  );
  const backupSrc = fs.readFileSync(
    new URL("../src/app/api/admin/backup/route.ts", import.meta.url),
    "utf8"
  );
  const actionsSrc = fs.readFileSync(
    new URL("../src/lib/actions/places.ts", import.meta.url),
    "utf8"
  ) + "\n" + fs.readFileSync(
    new URL("../src/lib/actions/places/duplicates.ts", import.meta.url),
    "utf8"
  );

  assert.ok(schemaSrc.includes('pgTable(\n  "place_locations"'));
  assert.ok(migrationSrc.includes('CREATE TABLE IF NOT EXISTS "place_locations"'));
  assert.ok(backupSrc.includes('"place_locations"'));
  assert.ok(actionsSrc.includes("keepAddressAsBranch"));
  assert.ok(actionsSrc.includes('formData.get("groupIntoPlaceId")'));
});

test("Descarte de coincidencias en Salud de datos: claves canónicas, filtrado y esquema", async () => {
  const {
    canonicalPairIds,
    buildDismissalPairKey,
    findSameNameCandidatesInSpace,
    findDuplicateGroupsInSpace,
  } = await import("../src/lib/place-identity.ts");

  // 1) canonicalPairIds y buildDismissalPairKey independientes del orden
  assert.deepEqual(canonicalPairIds("b-id", "a-id"), ["a-id", "b-id"]);
  assert.equal(
    buildDismissalPairKey("b-id", "a-id", "same_name"),
    buildDismissalPairKey("a-id", "b-id", "same_name")
  );
  assert.notEqual(
    buildDismissalPairKey("a-id", "b-id", "same_name"),
    buildDismissalPairKey("a-id", "b-id", "duplicate")
  );

  // 2) findSameNameCandidatesInSpace y findDuplicateGroupsInSpace excluyen los pares omitidos
  const sameNameDismissed = new Set([buildDismissalPairKey("s2", "s1", "same_name")]);
  const filteredSameName = findSameNameCandidatesInSpace(
    [
      {
        id: "s1",
        groupId: "g1",
        createdById: "u1",
        name: "Mesón Alegría",
        city: "Granada",
        address: "Calle Moras, 4",
        latitude: 37.175,
        longitude: -3.599,
      },
      {
        id: "s2",
        groupId: "g1",
        createdById: "u2",
        name: "Mesón la Alegría",
        city: "Valderrubio",
        address: "Calle San Francisco, 2",
        latitude: 37.234,
        longitude: -3.823,
      },
    ],
    sameNameDismissed
  );
  assert.equal(filteredSameName.size, 0);

  const duplicateDismissed = new Set([buildDismissalPairKey("p2", "p1", "duplicate")]);
  const filteredDuplicates = findDuplicateGroupsInSpace(
    [
      {
        id: "p1",
        groupId: "g1",
        createdById: "u1",
        name: "Restaurante La Bolera",
        city: "Colomera",
        address: "Av. Virgen de la Cabeza, 2A",
        latitude: 37.372,
        longitude: -3.714,
      },
      {
        id: "p2",
        groupId: "g1",
        createdById: "u2",
        name: "Restaurante La Bolera",
        city: "Colomera",
        address: "Av. Virgen de la Cabeza, 2A",
        latitude: 37.372,
        longitude: -3.714,
      },
    ],
    duplicateDismissed
  );
  assert.equal(filteredDuplicates.size, 0);

  // 3) Comprobación de tabla en esquema, migración y orden de backup
  const schemaSrc = fs.readFileSync(new URL("../src/db/schema.ts", import.meta.url), "utf8");
  const migrationSrc = fs.readFileSync(
    new URL("../drizzle/0020_place_match_dismissals.sql", import.meta.url),
    "utf8"
  );
  const backupSrc = fs.readFileSync(
    new URL("../src/app/api/admin/backup/route.ts", import.meta.url),
    "utf8"
  );
  assert.ok(schemaSrc.includes('pgTable(\n  "place_match_dismissals"'));
  assert.ok(schemaSrc.includes("placeMatchDismissals"));
  assert.ok(migrationSrc.includes('CREATE TABLE IF NOT EXISTS "place_match_dismissals"'));
  assert.ok(backupSrc.includes('"place_match_dismissals"'));

  const actionsSrc = fs.readFileSync(
    new URL("../src/lib/actions/places.ts", import.meta.url),
    "utf8"
  ) + "\n" + fs.readFileSync(
    new URL("../src/lib/actions/places/duplicates.ts", import.meta.url),
    "utf8"
  );
  const managerSrc = fs.readFileSync(
    new URL("../src/components/admin/PlacesTableManager.tsx", import.meta.url),
    "utf8"
  );
  const healthSrc = fs.readFileSync(
    new URL("../src/components/admin/DataHealthPanel.tsx", import.meta.url),
    "utf8"
  );

  assert.ok(actionsSrc.includes("export async function mergeMultiplePlacesAction"));
  assert.ok(actionsSrc.includes("finalName"));
  assert.ok(actionsSrc.includes("places_batch_grouped"));
  assert.ok(managerSrc.includes("mergeMultiplePlacesAction"));
  assert.ok(managerSrc.includes("make_primary_btn"));
  assert.ok(healthSrc.includes("sameNameMatches.map((m) => m.place.id)"));
});

test("Resolución de sedes al localizar sitio agrupado en el mapa", async () => {
  const { resolveMapFocusTarget } = await import("../src/lib/map-focus.ts");

  const samplePlaces = [
    {
      id: "p1",
      latitude: 37.176,
      longitude: -3.598,
      extraLocations: [
        { id: "loc-a", latitude: 37.129, longitude: -3.585 },
        { id: "loc-b", latitude: 37.192, longitude: -3.611 },
      ],
    },
  ];

  assert.deepEqual(resolveMapFocusTarget(samplePlaces, "p1"), {
    mode: "point",
    lat: 37.176,
    lng: -3.598,
    markerKey: "p1",
  });

  assert.deepEqual(resolveMapFocusTarget(samplePlaces, "p1", "p1::loc::loc-b"), {
    mode: "point",
    lat: 37.192,
    lng: -3.611,
    markerKey: "p1::loc::loc-b",
  });

  const allRes = resolveMapFocusTarget(samplePlaces, "p1", "p1::all");
  assert.equal(allRes?.mode, "bounds");
  if (allRes?.mode === "bounds") {
    assert.equal(allRes.points.length, 3);
    assert.deepEqual(allRes.markerKeys, ["p1", "p1::loc::loc-a", "p1::loc::loc-b"]);
  }
});

test("Detección unificada en /new cubre placeLocations y permite añadir dirección adicional en vivo", () => {
  const actionsSrc = fs.readFileSync(
    new URL("../src/lib/actions/places.ts", import.meta.url),
    "utf8"
  ) + "\n" + fs.readFileSync(
    new URL("../src/lib/actions/places/duplicates.ts", import.meta.url),
    "utf8"
  );
  const formSrc = fs.readFileSync(
    new URL("../src/components/places/NewPlaceForm.tsx", import.meta.url),
    "utf8"
  );

  assert.ok(identitySrc.includes('| "nearby"'));
  assert.ok(actionsSrc.includes("export async function findSpaceCandidateMatches"));
  assert.ok(actionsSrc.includes("from(placeLocations)\n    .where(inArray(placeLocations.placeId, placeIds))"));
  assert.ok(actionsSrc.includes("const proximityMatch = minDistanceMeters !== null && minDistanceMeters <= 120"));

  // Verificar que tanto la sugerencia en vivo como el bloqueo final ofrecen submitPlace(false, dup.id)
  const liveMatches = formSrc.match(/onClick=\{\(\) => submitPlace\(false, dup\.id\)\}/g) || [];
  assert.equal(liveMatches.length, 2);
});
