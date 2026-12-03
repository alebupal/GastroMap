import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

test("Accesibilidad: viewport permite zoom táctil y soporta viewportFit cover", () => {
  const layout = fs.readFileSync(path.join(root, "src/app/layout.tsx"), "utf8");
  assert.equal(layout.includes("userScalable: false"), false);
  assert.equal(layout.includes("maximumScale: 1"), false);
  assert.equal(layout.includes('viewportFit: "cover"'), true);
});

test("Cola offline: mutación de favoritos es idempotente (set_favorite)", () => {
  const queueSrc = fs.readFileSync(path.join(root, "src/lib/offlineQueue.ts"), "utf8");
  const cardSrc = fs.readFileSync(path.join(root, "src/components/places/PlaceCard.tsx"), "utf8");
  assert.equal(queueSrc.includes('type: "set_favorite"'), true);
  assert.equal(queueSrc.includes("setFavoriteAction"), true);
  assert.equal(cardSrc.includes('type: "set_favorite"'), true);
  assert.equal(cardSrc.includes("setFavoriteAction("), true);
});

test("Esquema DB: places incluye columna country y occasions.icon admite Material Symbols", () => {
  const schema = fs.readFileSync(path.join(root, "src/db/schema.ts"), "utf8");
  assert.equal(schema.includes('country: varchar("country"'), true);
  assert.equal(schema.includes('icon: varchar("icon", { length: 50 })'), true);
});

test("Mapa e i18n: sin coordenadas hardcodeadas de Granada ni textos fijos sin traducir", () => {
  const explorer = fs.readFileSync(
    path.join(root, "src/components/places/PlacesExplorer.tsx"),
    "utf8"
  );
  const docs = fs.readFileSync(
    path.join(root, "src/components/docs/DocsViewer.tsx"),
    "utf8"
  );
  assert.equal(explorer.includes("37.1773"), false);
  assert.equal(explorer.includes("Base de datos sincronizada localmente"), false);
  assert.equal(docs.includes("Centro de Documentación"), false);
});

test("Service Worker y caché: versionado por APP_VERSION, no-store en sw.js y autolimpieza en dev", () => {
  const sw = fs.readFileSync(path.join(root, "public/sw.js"), "utf8");
  const layout = fs.readFileSync(path.join(root, "src/app/layout.tsx"), "utf8");
  const explorer = fs.readFileSync(
    path.join(root, "src/components/places/PlacesExplorer.tsx"),
    "utf8"
  );
  const nextConfig = fs.readFileSync(path.join(root, "next.config.ts"), "utf8");

  assert.ok(sw.includes('searchParams.get("v")'));
  assert.ok(sw.includes('url.pathname === "/sw.js"'));
  assert.ok(sw.includes('url.pathname.startsWith("/_next/webpack-hmr")'));
  assert.ok(sw.includes('cache: "no-cache"'));

  assert.ok(layout.includes("APP_VERSION"));
  assert.ok(layout.includes("updateViaCache: 'none'"));
  assert.ok(layout.includes(".unregister()"));

  assert.equal(explorer.includes('serviceWorker.register("/sw.js")'), false);

  assert.ok(nextConfig.includes('source: "/sw.js"'));
  assert.ok(nextConfig.includes("no-cache, no-store, must-revalidate"));
});
