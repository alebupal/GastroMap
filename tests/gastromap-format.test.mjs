import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

import {
  buildGastromapList,
  parseGastromapList,
  serializeGastromapFile,
  sanitizeGastromapFilename,
  encodeGastromapHash,
  decodeGastromapHash,
  buildGastromapViewUrl,
} from "../src/lib/gastromap-format.ts";
import {
  resolveAppEdition,
  resolveMonetizationState,
} from "../src/lib/monetization.ts";

test("gastromap-format construye, serializa y valida archivos .gastromap", () => {
  const doc = buildGastromapList({
    title: "Sin gluten en Granada",
    description: "Ruta segura para celíacos",
    author: "@sin_gluten_es",
    updatedAt: "2026-12-24T08:00:00.000Z",
    places: [
      {
        name: "Bodegas Castañeda",
        city: "Granada",
        address: "C. Almireceros, 1-3",
        priceRange: "€€",
        note: "Opciones adaptadas",
        latitude: 37.1768,
        longitude: -3.5966,
        googleMapsUrl: "https://maps.google.com/?q=37.1768,-3.5966",
        tags: ["tapas", "centro"],
        dishes: ["tortilla"],
      },
      {
        name: "Sitio con URL insegura",
        googleMapsUrl: "javascript:alert(1)",
        latitude: 999,
        longitude: -3.5,
      },
      {
        name: "   ",
      },
    ],
  });

  assert.equal(doc.format, "gastromap");
  assert.equal(doc.version, 1);
  assert.equal(doc.places.length, 2);
  assert.equal(doc.places[0].googleMapsUrl, "https://maps.google.com/?q=37.1768,-3.5966");
  assert.equal(doc.places[1].googleMapsUrl, undefined);
  assert.equal(doc.places[1].latitude, undefined);

  const json = serializeGastromapFile(doc);
  const parsed = parseGastromapList(json);
  assert.deepEqual(parsed, doc);
  assert.equal(sanitizeGastromapFilename(doc.title), "sin-gluten-en-granada.gastromap");
  assert.equal(parseGastromapList("{not-json"), null);
});

test("gastromap-format ida y vuelta LZString URI-safe compatible con view.js", () => {
  const doc = buildGastromapList({
    title: "Ruta Café ☕",
    author: "@alebupal",
    places: [
      {
        name: "Finca Café",
        city: "Madrid",
        priceRange: "€",
        note: "Flat white top",
        latitude: 40.4234,
        longitude: -3.7021,
      },
    ],
  });

  const hash = encodeGastromapHash(doc);
  assert.ok(hash.length > 10);
  const decoded = decodeGastromapHash(hash);
  assert.deepEqual(decoded, doc);

  const built = buildGastromapViewUrl(doc, "http://127.0.0.1:4174/view.html");
  assert.ok(built.url.startsWith("http://127.0.0.1:4174/view.html#"));
  assert.equal(built.tooLong, false);

  // Comprobar que landing/view.js existe y usa el mismo alfabeto URI-safe
  const viewJsPath = path.join(process.cwd(), "landing", "view.js");
  const viewJs = fs.readFileSync(viewJsPath, "utf8");
  assert.ok(
    viewJs.includes("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+-$"),
    "view.js debe usar el alfabeto LZString URI-safe"
  );
  // Verificar sintaxis básica de view.js compilándolo con vm.Script
  assert.doesNotThrow(() => new vm.Script(viewJs, { filename: "view.js" }));
});

test("monetization respeta edition oss y modo servidor propio (Open Core)", () => {
  assert.equal(resolveAppEdition("oss"), "oss");
  assert.equal(resolveAppEdition("playStore"), "playStore");
  assert.equal(resolveAppEdition("play_store"), "playStore");
  assert.equal(resolveAppEdition(""), "oss");

  const ossState = resolveMonetizationState({
    isNativeAndroid: true,
    isAdFree: false,
    bannerId: "ca-app-pub-1234/5678",
    edition: "oss",
  });
  assert.equal(ossState.shouldShowAds, false);
  assert.equal(ossState.isAdFree, true);

  const serverModeState = resolveMonetizationState({
    isNativeAndroid: true,
    isAdFree: false,
    bannerId: "ca-app-pub-1234/5678",
    edition: "playStore",
    isServerMode: true,
  });
  assert.equal(serverModeState.shouldShowAds, false);

  const localPlayState = resolveMonetizationState({
    isNativeAndroid: true,
    isAdFree: false,
    bannerId: "ca-app-pub-1234/5678",
    edition: "playStore",
    isServerMode: false,
  });
  assert.equal(localPlayState.shouldShowAds, true);
});
