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
  assert.ok(layout.includes(".unregister()"));
  assert.equal(layout.includes('manifest: "/manifest.json"'), false);

  assert.equal(explorer.includes('serviceWorker.register("/sw.js")'), false);

  assert.ok(nextConfig.includes('source: "/sw.js"'));
  assert.ok(nextConfig.includes("no-cache, no-store, must-revalidate"));
});

test("Documentación local: /api/docs lee exclusivamente disco y Dockerfile copia los .MD", () => {
  const apiDocs = fs.readFileSync(
    path.join(root, "src/app/api/docs/[type]/route.ts"),
    "utf8"
  );
  const dockerfile = fs.readFileSync(path.join(root, "Dockerfile"), "utf8");
  const nextConfig = fs.readFileSync(path.join(root, "next.config.ts"), "utf8");

  assert.equal(/\braw\.githubusercontent\.com\b/.test(apiDocs), false);
  assert.equal(apiDocs.includes("fetch("), false);

  for (const docFile of [
    "README.MD",
    "README_ES.MD",
    "CHANGELOG.MD",
    "CHANGELOG_ES.MD",
    "DOCUMENTACION.MD",
    "DOCUMENTATION.MD",
  ]) {
    assert.ok(dockerfile.includes(docFile), `Dockerfile debe copiar ${docFile}`);
    assert.ok(nextConfig.includes(docFile), `next.config.ts debe incluir ${docFile}`);
  }
});

test("Demo genérica: seed.ts crea admin/admin sin referencias personales a alebupal", () => {
  const seed = fs.readFileSync(path.join(root, "src/lib/actions/seed.ts"), "utf8");
  const engine = fs.readFileSync(path.join(root, "src/lib/demo-auto-reset.ts"), "utf8");
  const seedData = fs.readFileSync(path.join(root, "src/lib/demo-seed-data.ts"), "utf8");
  assert.equal(seed.toLowerCase().includes("alebupal"), false);
  assert.equal(engine.toLowerCase().includes("alebupal"), false);
  assert.equal(seedData.toLowerCase().includes("alebupal"), false);
  assert.ok(seed.includes('username: "admin"'));
  assert.ok(seed.includes('email: "admin@gastromap.local"'));
  assert.ok(seed.includes('hashPassword("admin")'));
});

test("Demo auto-reiniciable: scheduler con lock anti-concurrencia, bloqueo por env/PIN y protección de rutas críticas", () => {
  const seed = fs.readFileSync(path.join(root, "src/lib/actions/seed.ts"), "utf8");
  const engine = fs.readFileSync(path.join(root, "src/lib/demo-auto-reset.ts"), "utf8");
  const seederUi = fs.readFileSync(path.join(root, "src/components/admin/DemoPlacesSeeder.tsx"), "utf8");
  const loginPage = fs.readFileSync(path.join(root, "src/app/(auth)/login/page.tsx"), "utf8");
  const settings = fs.readFileSync(path.join(root, "src/lib/actions/settings.ts"), "utf8");
  const backup = fs.readFileSync(path.join(root, "src/app/api/admin/backup/route.ts"), "utf8");
  const resetCli = fs.readFileSync(path.join(root, "scripts/reset-admin-password.mjs"), "utf8");

  assert.ok(seed.includes("export async function configureDemoAutoResetAction"));
  assert.ok(seed.includes("export async function runDemoResetNowAction"));
  assert.ok(seed.includes("verifyDemoAutoResetLock"));
  assert.ok(engine.includes("export async function ensureDemoAutoResetIfDue"));
  assert.ok(engine.includes("DEMO_AUTO_RESET_LOCKED"));
  assert.ok(engine.includes("DEMO_AUTO_RESET_ENABLED"));
  assert.ok(engine.includes("demo_auto_reset_lock_hash"));
  assert.ok(engine.includes("inFlightPromise"));
  assert.ok(seederUi.includes("configureDemoAutoResetAction"));
  assert.ok(seederUi.includes("runDemoResetNowAction"));
  assert.ok(seederUi.includes("autoConfig.envLocked"));
  assert.ok(seederUi.includes("autoConfig.hasPinLock"));
  assert.ok(loginPage.includes('demoConfig.scope === "full_instance"'));
  assert.ok(settings.includes('startsWith("demo_auto_reset_")'));
  assert.ok(settings.includes("demoConfig.locked"));
  assert.ok(backup.includes("demo_auto_reset_lock_hash"));
  assert.ok(backup.includes("demoConfig.locked"));
  assert.ok(resetCli.includes("--unlock-demo"));
});

test("Invitaciones a plataforma: inicializan Mapa Personal, limpian sesión previa y permiten enlaces libres", () => {
  const authActions = fs.readFileSync(path.join(root, "src/lib/actions/auth.ts"), "utf8");
  const inviteForm = fs.readFileSync(
    path.join(root, "src/components/auth/RegisterInviteForm.tsx"),
    "utf8"
  );
  assert.ok(authActions.includes("ensureDefaultOccasionsForScope(buildScopeKey(null, newUser.id))"));
  assert.ok(authActions.includes('cookieStore.set(ACTIVE_SPACE_COOKIE, "personal"'));
  assert.ok(authActions.includes("set({ usedAt: new Date() })"));
  assert.ok(authActions.includes("deleteImpersonatorSessionCookie"));
  assert.ok(inviteForm.includes("window.location.assign"));
});

test("CLI Docker reset admin, cuentas demo/demo y SEO de landing", () => {
  const dockerfile = fs.readFileSync(path.join(root, "Dockerfile"), "utf8");
  const pkg = fs.readFileSync(path.join(root, "package.json"), "utf8");
  const resetCli = fs.readFileSync(path.join(root, "scripts/reset-admin-password.mjs"), "utf8");
  const engine = fs.readFileSync(path.join(root, "src/lib/demo-auto-reset.ts"), "utf8");
  const seedData = fs.readFileSync(path.join(root, "src/lib/demo-seed-data.ts"), "utf8");
  const combinedEngine = `${engine}\n${seedData}`;
  const loginPage = fs.readFileSync(path.join(root, "src/app/(auth)/login/page.tsx"), "utf8");
  const landingHtml = fs.readFileSync(path.join(root, "landing/index.html"), "utf8");
  const docsApi = fs.readFileSync(path.join(root, "src/app/api/docs/[type]/route.ts"), "utf8");

  assert.ok(dockerfile.includes("scripts/reset-admin-password.mjs"));
  assert.ok(pkg.includes('"admin:reset-password"'));
  assert.ok(resetCli.includes("argon2.argon2id"));
  assert.ok(engine.includes('username: "demo"'));
  assert.ok(loginPage.includes("isDemoActive"));
  assert.ok(loginPage.includes("demo / demo"));
  assert.ok(/https:\/\/demo\.gastromap\.duckdns\.org\//.test(landingHtml));
  assert.ok(landingHtml.includes("application/ld+json"));
  assert.ok(docsApi.includes("Access-Control-Allow-Origin"));
  assert.ok(fs.existsSync(path.join(root, "landing/robots.txt")));
  assert.ok(fs.existsSync(path.join(root, "landing/sitemap.xml")));
  assert.ok(fs.existsSync(path.join(root, "landing/og-image.svg")));
  assert.ok(fs.existsSync(path.join(root, "landing/og-image.png")));
  assert.ok(fs.existsSync(path.join(root, "landing/favicon.png")));
  assert.ok(fs.existsSync(path.join(root, "src/app/robots.ts")));
  const layoutSrc = fs.readFileSync(path.join(root, "src/app/layout.tsx"), "utf8");
  const homeSrc = fs.readFileSync(path.join(root, "src/app/page.tsx"), "utf8");
  assert.ok(layoutSrc.includes("index: false"));
  assert.ok(homeSrc.includes('t("nav.official_website")'));
  assert.ok(combinedEngine.includes("extraLocations?: DemoExtraLocation[]"));
  assert.ok(engine.includes("await db.insert(placeLocations).values("));
  const demoSeedCatalog = engine.slice(engine.indexOf("export const DEMO_PLACES"));
  assert.equal(demoSeedCatalog.toLowerCase().includes("granada"), false);
  assert.ok(engine.includes("DEMO_PERSONAL_PLACES"));
  assert.ok(engine.includes("DEMO_PUBLIC_GUIDE_SLUG"));
  assert.ok(engine.includes("DEMO_POLL_TITLE"));
  assert.ok(engine.includes("await db.delete(occasions)"));
  assert.ok(engine.includes("await db.delete(tags)"));
});
