import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  getAppCapabilities,
  isFeatureAvailableInMode,
  normalizeServerUrl,
  resolveRuntimeMode,
} from "../src/lib/app-capabilities.ts";
import {
  buildServerMigrationPayload,
  filterLocalPlacesByRadius,
  mapLocalPlacesToImportPayload,
} from "../src/lib/local-db/local-store.ts";
import {
  LOCAL_SQLITE_INDEX_STATEMENTS,
  LOCAL_SQLITE_SCHEMA_STATEMENTS,
} from "../src/lib/local-db/sqlite-schema.ts";
import {
  hasActiveAdFreeEntitlement,
  resolveMonetizationState,
} from "../src/lib/monetization.ts";

test("app-capabilities separa correctamente las funciones de modo local y servidor", () => {
  assert.equal(resolveRuntimeMode(undefined), "server");
  assert.equal(resolveRuntimeMode("local"), "local");

  const localCaps = getAppCapabilities("local");
  assert.equal(localCaps.isLocal, true);
  assert.equal(localCaps.canUseGroups, false);
  assert.equal(localCaps.canUsePolls, false);
  assert.equal(localCaps.canSharePublicLinks, false);
  assert.equal(localCaps.canConnectServer, true);

  const serverCaps = getAppCapabilities("server");
  assert.equal(serverCaps.isServer, true);
  assert.equal(serverCaps.canUseGroups, true);
  assert.equal(serverCaps.canUsePolls, true);
  assert.equal(serverCaps.canSharePublicLinks, true);
  assert.equal(serverCaps.canConnectServer, false);

  assert.equal(isFeatureAvailableInMode("explore", "local"), false);
  assert.equal(isFeatureAvailableInMode("explore", "server"), true);
});

test("normalizeServerUrl normaliza protocolos y rechaza URLs inválidas", () => {
  assert.equal(
    normalizeServerUrl("demo.gastromap.duckdns.org/"),
    "https://demo.gastromap.duckdns.org"
  );
  assert.equal(normalizeServerUrl("http://192.168.1.10:3000/"), "http://192.168.1.10:3000");
  assert.equal(normalizeServerUrl("ftp://invalid.local"), null);
  assert.equal(normalizeServerUrl("   "), null);
});

test("filterLocalPlacesByRadius calcula distancia Haversine y buildServerMigrationPayload excluye borrados", () => {
  const places = [
    {
      id: "p1",
      name: "Centro Madrid",
      lat: 40.4168,
      lng: -3.7038,
      status: "visited",
      createdAt: "2026-12-20T10:00:00Z",
      updatedAt: "2026-12-20T10:00:00Z",
    },
    {
      id: "p2",
      name: "Lejos Barcelona",
      lat: 41.3874,
      lng: 2.1686,
      status: "pending",
      createdAt: "2026-12-20T11:00:00Z",
      updatedAt: "2026-12-20T11:00:00Z",
    },
    {
      id: "p3",
      name: "Borrado",
      lat: 40.417,
      lng: -3.704,
      status: "pending",
      deletedAt: "2026-12-20T12:00:00Z",
      createdAt: "2026-12-20T09:00:00Z",
      updatedAt: "2026-12-20T12:00:00Z",
    },
  ];

  const near = filterLocalPlacesByRadius(places, {
    nearLat: 40.4169,
    nearLng: -3.7035,
    maxDistanceKm: 10,
  });
  assert.equal(near.length, 1);
  assert.equal(near[0].id, "p1");
  assert.ok((near[0].distanceKm ?? 99) < 1);

  const payload = buildServerMigrationPayload(places);
  assert.equal(payload.source, "android-local");
  assert.equal(payload.places.length, 2);

  const importItems = mapLocalPlacesToImportPayload(places);
  assert.equal(importItems.length, 2);
  assert.equal(importItems[0].latitude, 40.4168);
  assert.equal(importItems[0].personalStatus, "visited");
});

test("esquema SQLite local y shell móvil en android-app/ están presentes", () => {
  assert.ok(LOCAL_SQLITE_SCHEMA_STATEMENTS.length >= 10);
  assert.ok(LOCAL_SQLITE_INDEX_STATEMENTS.length >= 3);
  const mobileHtml = fs.readFileSync(
    path.join(process.cwd(), "android-app", "www", "index.html"),
    "utf8"
  );
  assert.match(mobileHtml, /id="mode-selector"/);
  assert.match(mobileHtml, /id="local-workspace"/);
  assert.match(mobileHtml, /id="local-map"/);
  assert.match(mobileHtml, /id="filter-status"/);
  assert.match(mobileHtml, /id="filter-price"/);
  assert.match(mobileHtml, /id="filter-city"/);
  assert.match(mobileHtml, /id="filter-fav"/);
  assert.match(mobileHtml, /id="near-me-btn"/);
  assert.match(mobileHtml, /id="import-json-input"/);
  assert.match(mobileHtml, /id="migrate-server-btn"/);
  assert.match(mobileHtml, /id="adfree-modal"/);
  assert.match(mobileHtml, /id="place-detail-modal"/);
  assert.match(mobileHtml, /id="local-lists-wrap"/);
  assert.ok(fs.existsSync(path.join(process.cwd(), "android-app", "package.json")));
  assert.ok(fs.existsSync(path.join(process.cwd(), "android-app", ".env.android.example")));
  assert.ok(
    fs.existsSync(path.join(process.cwd(), "android-app", "www", "monetization-bridge.js"))
  );
  assert.ok(
    fs.existsSync(
      path.join(process.cwd(), "android-app", "scripts", "generate-runtime-config.mjs")
    )
  );
});

test("monetization nunca muestra anuncios en web y respeta suscripción ad_free en Android", () => {
  const webState = resolveMonetizationState({
    isNativeAndroid: false,
    isAdFree: false,
    bannerId: "ca-app-pub-123/456",
  });
  assert.equal(webState.shouldShowAds, false);

  const androidFree = resolveMonetizationState({
    isNativeAndroid: true,
    isAdFree: false,
    bannerId: "ca-app-pub-123/456",
  });
  assert.equal(androidFree.shouldShowAds, true);
  assert.equal(androidFree.bannerId, "ca-app-pub-123/456");

  const androidSubscribed = resolveMonetizationState({
    isNativeAndroid: true,
    isAdFree: true,
    bannerId: "ca-app-pub-123/456",
    activePlan: "yearly",
  });
  assert.equal(androidSubscribed.shouldShowAds, false);
  assert.equal(androidSubscribed.activePlan, "yearly");

  assert.equal(hasActiveAdFreeEntitlement({ ad_free: { isActive: true } }), true);
  assert.equal(hasActiveAdFreeEntitlement({ ad_free: { isActive: false } }), false);
});
