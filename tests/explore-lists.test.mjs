import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

const {
  getExploreWindowStart,
  computeExploreTrendingScore,
  sortAndFilterExploreLists,
} = await import("../src/lib/explore-lists.ts");

function makeSampleEntries(nowIso = "2026-06-15T12:00:00.000Z") {
  const nowMs = new Date(nowIso).getTime();
  const h = 3_600_000;
  const d = 24 * h;

  return [
    {
      id: "list-old-viral",
      name: "Clásicos Europeos",
      description: "Recopilación histórica de París y Roma",
      icon: "🌍",
      shareSlug: "clasicos-europeos",
      createdAt: new Date(nowMs - 45 * d).toISOString(),
      authorName: "Ana",
      authorUsername: "ana_demo",
      groupName: "Grupo Viajeros",
      groupIcon: "✈️",
      stopsCount: 10,
      hasItinerary: false,
      daysCount: 0,
      cities: ["París, Francia", "Roma, Italia"],
      previewNames: ["Bistró Montmartre", "Trattoria del Ponte"],
      upvotesCount: 25,
      votesInRange: 0,
      userHasVoted: false,
    },
    {
      id: "list-trending-now",
      name: "Ruta Fin de Semana en Madrid",
      description: "Itinerario gastronómico por barrios",
      icon: "🧳",
      shareSlug: "ruta-madrid",
      createdAt: new Date(nowMs - 10 * h).toISOString(),
      authorName: "Admin",
      authorUsername: "admin",
      groupName: "Grupo Demo",
      groupIcon: "🍻",
      stopsCount: 6,
      hasItinerary: true,
      daysCount: 2,
      cities: ["Madrid, España"],
      previewNames: ["Taberna del Centro", "Brasa del Norte"],
      upvotesCount: 8,
      votesInRange: 6,
      userHasVoted: true,
    },
    {
      id: "list-brand-new",
      name: "Ruta Costera del Sur",
      description: "Arroces y espetos frente al mar en Málaga",
      icon: "🏖️",
      shareSlug: "ruta-costa",
      createdAt: new Date(nowMs - 2 * h).toISOString(),
      authorName: "Lucía",
      authorUsername: "lucia",
      groupName: "Costa Lovers",
      groupIcon: "🌊",
      stopsCount: 4,
      hasItinerary: true,
      daysCount: 3,
      cities: ["Valencia, España", "Málaga, España"],
      previewNames: ["Arrocería Costa", "Chiringuito Horizonte"],
      upvotesCount: 1,
      votesInRange: 1,
      userHasVoted: false,
    },
  ];
}

test("getExploreWindowStart calcula correctamente cada ventana temporal", () => {
  const now = new Date("2026-06-15T12:00:00.000Z");
  assert.equal(getExploreWindowStart("all", now), null);
  assert.equal(getExploreWindowStart("day", now)?.toISOString(), "2026-06-14T12:00:00.000Z");
  assert.equal(getExploreWindowStart("week", now)?.toISOString(), "2026-06-08T12:00:00.000Z");
  assert.equal(getExploreWindowStart("month", now)?.toISOString(), "2026-05-16T12:00:00.000Z");
  assert.equal(getExploreWindowStart("year", now)?.toISOString(), "2025-06-15T12:00:00.000Z");
});

test("computeExploreTrendingScore prioriza actividad reciente sobre listas antiguas sin momentum", () => {
  const now = new Date("2026-06-15T12:00:00.000Z");
  const [oldViral, trendingNow] = makeSampleEntries(now.toISOString());

  const oldScore = computeExploreTrendingScore(oldViral, now);
  const hotScore = computeExploreTrendingScore(trendingNow, now);

  assert.ok(hotScore > oldScore, `Esperado hotScore (${hotScore}) > oldScore (${oldScore})`);
});

test("sortAndFilterExploreLists ordena por trending, recent y top respetando ventanas temporales", () => {
  const now = new Date("2026-06-15T12:00:00.000Z");
  const entries = makeSampleEntries(now.toISOString());

  // 1) Top siempre: gana la lista con más upvotesCount (25)
  const topAll = sortAndFilterExploreLists(entries, { sort: "top", range: "all", now });
  assert.deepEqual(
    topAll.map((e) => e.id),
    ["list-old-viral", "list-trending-now", "list-brand-new"]
  );

  // 2) Top esta semana: excluye la antigua sin votos ni creación en la semana y ordena por votesInRange
  const topWeek = sortAndFilterExploreLists(entries, { sort: "top", range: "week", now });
  assert.deepEqual(
    topWeek.map((e) => e.id),
    ["list-trending-now", "list-brand-new"]
  );

  // 3) Recientes hoy: la más nueva (2h) delante de la de 10h, excluyendo 45d
  const recentDay = sortAndFilterExploreLists(entries, { sort: "recent", range: "day", now });
  assert.deepEqual(
    recentDay.map((e) => e.id),
    ["list-brand-new", "list-trending-now"]
  );

  // 4) Trending: la de 10h con 6 votos recientes supera tanto a la de 45d como a la de 2h con 1 voto
  const trendingAll = sortAndFilterExploreLists(entries, { sort: "trending", range: "week", now });
  assert.equal(trendingAll[0].id, "list-trending-now");
});

test("sortAndFilterExploreLists filtra sin tildes por texto y por solo itinerarios", () => {
  const now = new Date("2026-06-15T12:00:00.000Z");
  const entries = makeSampleEntries(now.toISOString());

  // Búsqueda sin tilde en ciudad ("Malaga" -> "Málaga, España")
  const byCity = sortAndFilterExploreLists(entries, { query: "malaga", range: "all", now });
  assert.deepEqual(
    byCity.map((e) => e.id),
    ["list-brand-new"]
  );

  // Filtro de solo itinerarios excluye Clasicos Europeos (hasItinerary: false)
  const itinerariesOnly = sortAndFilterExploreLists(entries, {
    onlyItinerary: true,
    range: "all",
    sort: "top",
    now,
  });
  assert.deepEqual(
    itinerariesOnly.map((e) => e.id),
    ["list-trending-now", "list-brand-new"]
  );
});

test("Esquema, migración 0021, backup JSON e interruptor admin para Explorar están sincronizados", () => {
  const schema = fs.readFileSync(path.join(root, "src/db/schema.ts"), "utf8");
  const migration = fs.readFileSync(path.join(root, "drizzle/0021_place_list_votes.sql"), "utf8");
  const journal = JSON.parse(
    fs.readFileSync(path.join(root, "drizzle/meta/_journal.json"), "utf8")
  );
  const backup = fs.readFileSync(path.join(root, "src/app/api/admin/backup/route.ts"), "utf8");
  const settings = fs.readFileSync(path.join(root, "src/lib/actions/settings.ts"), "utf8");
  const settingsMgr = fs.readFileSync(
    path.join(root, "src/components/admin/SettingsManager.tsx"),
    "utf8"
  );
  const header = fs.readFileSync(path.join(root, "src/components/profile/UserHeader.tsx"), "utf8");
  const listsActions = fs.readFileSync(path.join(root, "src/lib/actions/lists.ts"), "utf8");

  assert.ok(schema.includes('place_list_votes'));
  assert.ok(schema.includes('place_list_votes_list_user_idx'));
  assert.ok(migration.includes('CREATE TABLE IF NOT EXISTS "place_list_votes"'));
  assert.ok(
    journal.entries.some((entry) => entry.idx === 21 && entry.tag === "0021_place_list_votes")
  );
  assert.ok(backup.includes('"place_list_votes"'));
  assert.ok(settings.includes("isExploreListsEnabled"));
  assert.ok(settings.includes("explore_lists_enabled"));
  assert.ok(settingsMgr.includes("explore_lists_enabled"));
  assert.ok(header.includes("exploreListsEnabled"));
  assert.ok(header.includes('href="/explore"'));
  assert.ok(listsActions.includes("createListCopy"));
  assert.ok(listsActions.includes("importPublicGuidePlaceToSpaceAction"));
  assert.ok(listsActions.includes("upvotesCount"));

  const guideView = fs.readFileSync(
    path.join(root, "src/components/places/PublicGuideView.tsx"),
    "utf8"
  );
  assert.ok(guideView.includes("importPublicGuidePlaceToSpaceAction"));
  assert.ok(guideView.includes("lists.add_place_to_my_map"));
});

test("Demo de listas públicas usa autores variados, votos escalonados y Madrid sin locales de México", () => {
  const demoSrc = fs.readFileSync(path.join(root, "src/lib/demo-auto-reset.ts"), "utf8");
  const demoSeedSrc = fs.readFileSync(path.join(root, "src/lib/demo-seed-data.ts"), "utf8");
  const combinedDemoSrc = `${demoSrc}\n${demoSeedSrc}`;
  const start = demoSrc.indexOf("const demoListsSpec");
  const end = demoSrc.indexOf("for (const spec of demoListsSpec)");
  assert.ok(start !== -1 && end > start, "Debe localizar demoListsSpec");
  const specBlock = demoSrc.slice(start, end);

  const madridListStart = specBlock.indexOf('name: "Ruta Fin de Semana en Madrid"');
  const nextListStart = specBlock.indexOf('name: "Top Tapas Económicas');
  assert.ok(madridListStart !== -1 && nextListStart > madridListStart);
  const madridBlock = specBlock.slice(madridListStart, nextListStart);

  assert.equal(madridBlock.includes("Taquería Alameda"), false);
  assert.ok(madridBlock.includes("Vermutería Argumosa"));

  for (const owner of ["admin", "sofia_demo", "clara_demo", "ana_demo", "luis_demo", "mateo_demo"]) {
    assert.ok(
      specBlock.includes(`ownerUsername: "${owner}"`),
      `Falta lista demo de ${owner}`
    );
  }

  for (const groupName of [
    "Ruta Gastronómica España",
    "Viajeros Foodie & Brunch",
    "Mesa Especial & Vinos",
  ]) {
    assert.ok(combinedDemoSrc.includes(groupName), `Falta grupo demo ${groupName}`);
  }
  assert.ok(demoSrc.includes("DEMO_EXTRA_GROUPS"));
  assert.ok(demoSrc.includes("DEMO_TRASH_PLACE_NAME"));
  assert.ok(combinedDemoSrc.includes('status: "closed"'));
  assert.ok(combinedDemoSrc.includes("pendingJoinRequests"));
});
