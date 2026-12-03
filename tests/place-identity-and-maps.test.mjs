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
