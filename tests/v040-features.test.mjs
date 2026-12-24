import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const rootDir = path.resolve(import.meta.dirname, "..");

function readSrc(relPath) {
  return fs.readFileSync(path.join(rootDir, relPath), "utf8");
}

test("v0.4.0 schema removes phone/website and adds closed state, polls & trip dayLabel", () => {
  const schema = readSrc("src/db/schema.ts");
  assert.doesNotMatch(schema, /\bphone\s*:/);
  assert.doesNotMatch(schema, /\bwebsite\s*:/);
  assert.match(schema, /isClosed:\s*boolean\("is_closed"\)\.notNull\(\)\.default\(false\)/);
  assert.match(schema, /dayLabel:\s*varchar\("day_label"/);
  assert.match(schema, /export const groupPolls = pgTable\(/);
  assert.match(schema, /export const groupPollOptions = pgTable\(/);
  assert.match(schema, /export const groupPollVotes = pgTable\(/);
});

test("v0.4.0 backup INSERT_ORDER includes group poll tables", () => {
  const backup = readSrc("src/app/api/admin/backup/route.ts");
  assert.match(backup, /"group_polls"/);
  assert.match(backup, /"group_poll_options"/);
  assert.match(backup, /"group_poll_votes"/);
});

test("v0.4.0 polls actions enforce auth, membership and isGroupAdmin", () => {
  const polls = readSrc("src/lib/actions/polls.ts");
  assert.match(polls, /export async function getGroupPollsAction/);
  assert.match(polls, /export async function createGroupPollAction/);
  assert.match(polls, /export async function togglePollVoteAction/);
  assert.match(polls, /export async function closeGroupPollAction/);
  assert.match(polls, /export async function deleteGroupPollAction/);
  assert.match(polls, /getCurrentUser\(/);
  assert.match(polls, /getGroupMembership\(/);
  assert.match(polls, /membership\.isGroupAdmin/);
  assert.doesNotMatch(polls, /membership\.role/);
});

test("v0.4.0 activity actions scope by active workspace and exclude deleted places", () => {
  const activity = readSrc("src/lib/actions/activity.ts");
  assert.match(activity, /export async function getGroupActivityAction/);
  assert.match(activity, /getActiveWorkspace\(/);
  assert.match(activity, /isNull\(places\.deletedAt\)/);
});

test("v0.4.0 lists itinerary exposes updateListItemMetaAction and guide import", () => {
  const lists = readSrc("src/lib/actions/lists.ts");
  assert.match(lists, /dayLabel:\s*string \| null/);
  assert.match(lists, /export async function updateListItemMetaAction/);
  assert.match(lists, /export async function importPublicGuideToSpaceAction/);
  assert.match(lists, /canManageList\(/);
  assert.match(lists, /isNull\(places\.deletedAt\)/);
});

test("v0.4.0 activity pulse badge & lists autocomplete remove hardcoded 4-day limit", () => {
  const activity = readSrc("src/lib/actions/activity.ts");
  assert.match(activity, /export async function getGroupPulseBadgeAction/);

  const listsModal = readSrc("src/components/profile/ListsModal.tsx");
  assert.doesNotMatch(listsModal, /\[1,\s*2,\s*3,\s*4\]/);
  assert.match(listsModal, /<datalist/);

  const dataHealth = readSrc("src/components/admin/DataHealthPanel.tsx");
  assert.match(dataHealth, /"closed"/);
  assert.match(dataHealth, /togglePlaceClosedAction/);
});

test("v0.4.0 generatePlacesPdf handles dayLabel headers and stopNote cleanly", async () => {
  const { generatePlacesPdf } = await import("../src/lib/pdf.ts");
  const bytes = generatePlacesPdf(
    [
      {
        name: "Bar La Esquina",
        city: "Granada",
        priceRange: "€",
        dayLabel: "Viernes",
        stopNote: "Pedir ensaladilla",
        notes: "Tapas clásicas",
      },
      {
        name: "Bodega Norte",
        city: "Granada",
        priceRange: "€€",
        dayLabel: "Sábado",
      },
    ],
    "Escapada Granada"
  );
  assert.ok(bytes instanceof Uint8Array);
  const text = Buffer.from(bytes).toString("latin1");
  assert.match(text, /%PDF-1\.4/);
  assert.match(text, /VIERNES/);
  assert.match(text, /Pedir ensaladilla/);
  assert.match(text, /GastroMap\s+\|\s+gastromap\.duckdns\.org/);
});

test("v0.4.0 buildCanonicalGoogleMapsUrl converts share.google / Search redirects into Maps URLs", async () => {
  const { buildCanonicalGoogleMapsUrl, parseGoogleMapsUrl } = await import("../src/lib/maps.ts");

  const searchRedirect =
    "https://www.google.com/search?kgmid=/g/11f5jnjrq0&q=Bodega+del+Genov%C3%A9s&utm_source=sh/x/loc/uni/m1/1";
  const parsed = parseGoogleMapsUrl(searchRedirect);
  assert.equal(parsed.name, "Bodega del Genovés");

  const canonical = buildCanonicalGoogleMapsUrl({
    resolvedUrl: searchRedirect,
    originalUrl: "https://share.google/UlzNtDxEGMuTG3Wih",
    name: parsed.name,
    address: "Granada",
    latitude: 37.176,
    longitude: -3.597,
  });
  assert.ok(canonical);
  assert.match(canonical, /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=/);
  assert.match(decodeURIComponent(canonical), /Bodega del Genovés/);

  const withPlaceId = buildCanonicalGoogleMapsUrl({
    name: "Bodega del Genovés",
    googlePlaceId: "ChIJ12345",
  });
  assert.equal(
    withPlaceId,
    "https://www.google.com/maps/search/?api=1&query=Bodega%20del%20Genov%C3%A9s&query_place_id=ChIJ12345"
  );

  const mapsUriPreferred = buildCanonicalGoogleMapsUrl({
    googleMapsUri: "https://maps.google.com/?cid=12345",
    name: "Bodega del Genovés",
    googlePlaceId: "ChIJ12345",
  });
  assert.equal(mapsUriPreferred, "https://maps.google.com/?cid=12345");

  const coordsFallback = buildCanonicalGoogleMapsUrl({
    latitude: 37.176,
    longitude: -3.597,
  });
  assert.equal(coordsFallback, "https://www.google.com/maps/search/?api=1&query=37.176,-3.597");
});

test("v0.4.0 optimizeStopsByProximity orders stops by distance within each day", async () => {
  const { optimizeStopsByProximity } = await import("../src/lib/route-order.ts");

  const sortedGlobal = optimizeStopsByProximity([
    { id: "start", latitude: 37.176, longitude: -3.598 },
    { id: "far", latitude: 37.21, longitude: -3.65 },
    { id: "near", latitude: 37.177, longitude: -3.599 },
    { id: "nocoord", latitude: null, longitude: null },
  ]);
  assert.deepEqual(
    sortedGlobal.map((s) => s.id),
    ["start", "near", "far", "nocoord"]
  );

  const sortedByDay = optimizeStopsByProximity([
    { id: "d1-start", dayLabel: "Viernes", latitude: 37.176, longitude: -3.598 },
    { id: "d1-far", dayLabel: "Viernes", latitude: 37.21, longitude: -3.65 },
    { id: "d2-a", dayLabel: "Sábado", latitude: 40.416, longitude: -3.703 },
    { id: "d1-near", dayLabel: "Viernes", latitude: 37.177, longitude: -3.599 },
  ]);
  assert.deepEqual(
    sortedByDay.map((s) => s.id),
    ["d1-start", "d1-near", "d1-far", "d2-a"]
  );
});

test("v0.4.0 resolveBulkMapLinksAction enforces auth guard in export-import.ts", () => {
  const ei = readSrc("src/lib/actions/export-import.ts");
  assert.match(ei, /export async function resolveBulkMapLinksAction/);
  assert.match(ei, /getCurrentUser\(/);
});

test("v0.4.0 generatePlaceIcsEvent builds valid RFC 5545 VCALENDAR with escaping", async () => {
  const { generatePlaceIcsEvent } = await import("../src/lib/calendar.ts");
  const ics = generatePlaceIcsEvent({
    title: "Cena; Casa Paco, Tapas",
    startDate: new Date("2026-12-10T20:00:00.000Z"),
    durationMinutes: 90,
    location: "Casa Paco, Calle Real, Granada",
    description: "Pedir croquetas\nMesa en terraza",
    url: "https://www.google.com/maps/search/?api=1&query=37.176,-3.597",
    uid: "test-uid@gastromap.app",
  });
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /BEGIN:VEVENT\r\n/);
  assert.match(ics, /UID:test-uid@gastromap\.app/);
  assert.match(ics, /DTSTART:20261210T200000Z/);
  assert.match(ics, /DTEND:20261210T213000Z/);
  assert.match(ics, /SUMMARY:Cena\\; Casa Paco\\, Tapas/);
  assert.match(ics, /LOCATION:Casa Paco\\, Calle Real\\, Granada/);
  assert.match(ics, /DESCRIPTION:Pedir croquetas\\nMesa en terraza/);
  assert.match(ics, /END:VEVENT\r\nEND:VCALENDAR/);
});

test("v0.4.0 Apple Maps & raw coordinates resolve cleanly to canonical Google Maps links", async () => {
  const {
    parseRawCoordinates,
    isAppleMapsUrl,
    parseAppleMapsUrl,
    isSupportedMapInput,
    buildCanonicalGoogleMapsUrl,
  } = await import("../src/lib/maps.ts");

  assert.deepEqual(parseRawCoordinates("40.4168, -3.7038"), {
    latitude: 40.4168,
    longitude: -3.7038,
  });
  assert.equal(parseRawCoordinates("https://maps.google.com/?q=40.4,-3.7"), null);
  assert.equal(parseRawCoordinates("95.00, 10.00"), null);

  const appleUrl =
    "https://maps.apple.com/?ll=40.4168,-3.7038&q=Casa+Lucio&address=C.+de+la+Cava+Baja,+Madrid";
  assert.equal(isAppleMapsUrl(appleUrl), true);
  assert.equal(isSupportedMapInput(appleUrl), true);
  assert.equal(isSupportedMapInput("40.4168, -3.7038"), true);

  const parsedApple = parseAppleMapsUrl(appleUrl);
  assert.equal(parsedApple.name, "Casa Lucio");
  assert.equal(parsedApple.latitude, 40.4168);
  assert.equal(parsedApple.longitude, -3.7038);

  const canonicalFromApple = buildCanonicalGoogleMapsUrl({
    resolvedUrl: appleUrl,
    name: parsedApple.name,
    address: parsedApple.address,
    latitude: parsedApple.latitude,
    longitude: parsedApple.longitude,
  });
  assert.ok(canonicalFromApple);
  assert.match(canonicalFromApple, /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=/);
  assert.match(decodeURIComponent(canonicalFromApple), /Casa Lucio/);
});

test("v0.4.0 buildGoogleMapsRouteUrl builds multi-stop directions URL or null", async () => {
  const { buildGoogleMapsRouteUrl } = await import("../src/lib/route-order.ts");

  assert.equal(buildGoogleMapsRouteUrl([{ latitude: 37.176, longitude: -3.598 }]), null);

  const route = buildGoogleMapsRouteUrl([
    { latitude: 37.176, longitude: -3.598 },
    { latitude: null, longitude: null },
    { latitude: 37.181, longitude: -3.601 },
    { latitude: 37.189, longitude: -3.605 },
  ]);
  assert.ok(route);
  assert.match(route, /^https:\/\/www\.google\.com\/maps\/dir\/\?/);
  const parsed = new URL(route);
  assert.equal(parsed.searchParams.get("origin"), "37.176,-3.598");
  assert.equal(parsed.searchParams.get("waypoints"), "37.181,-3.601");
  assert.equal(parsed.searchParams.get("destination"), "37.189,-3.605");
});

test("v0.4.0 polls focusPollId cross-space support and stats passport/leaderboard exist", () => {
  const pollsSrc = readSrc("src/lib/actions/polls.ts");
  assert.match(pollsSrc, /focusPollId\?: string \| null/);
  assert.match(pollsSrc, /isMemberInWorkspace/);

  const statsSrc = readSrc("src/lib/actions/stats.ts");
  assert.match(statsSrc, /passport:/);
  assert.match(statsSrc, /groupLeaderboard:/);
  assert.match(statsSrc, /highestConsensusPlace/);
});

test("v0.4.0 formatTravelTimeEstimate and buildChainedPlan compute ETAs and walkable combos", async () => {
  const { formatTravelTimeEstimate, buildChainedPlan } = await import(
    "../src/lib/route-order.ts"
  );

  assert.deepEqual(formatTravelTimeEstimate(375), { mode: "walk", minutes: 5 });
  assert.deepEqual(formatTravelTimeEstimate(4000), { mode: "drive", minutes: 8 });

  const candidates = [
    { id: "t1", occasions: ["tapear"], latitude: 37.176, longitude: -3.598 },
    { id: "c-far", occasions: ["comer"], latitude: 37.25, longitude: -3.7 },
    { id: "c-near", occasions: ["comer"], latitude: 37.177, longitude: -3.599 },
    { id: "k-near", occasions: ["copas"], latitude: 37.178, longitude: -3.5995 },
  ];
  const chain = buildChainedPlan(candidates, ["tapear", "comer", "copas"], 0);
  assert.ok(chain);
  assert.equal(chain.stops.length, 3);
  assert.deepEqual(
    chain.stops.map((s) => s.place.id),
    ["t1", "c-near", "k-near"]
  );
  assert.ok(chain.totalMeters < 500);
});

test("v0.4.0 generateTripIcsCalendar emits multi-day VCALENDAR with ordered events", async () => {
  const { generateTripIcsCalendar } = await import("../src/lib/calendar.ts");
  const ics = generateTripIcsCalendar({
    tripName: "Escapada Granada",
    startDate: new Date("2026-12-10T00:00:00"),
    items: [
      {
        name: "Bodegas Castañeda",
        dayLabel: "Día 1",
        note: "Tomar vino de la casa",
        latitude: 37.176,
        longitude: -3.598,
      },
      {
        name: "Bar Los Diamantes",
        dayLabel: "Día 2",
        city: "Granada",
      },
    ],
  });
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /X-WR-CALNAME:Escapada Granada/);
  assert.match(ics, /SUMMARY:\[Día 1\] Bodegas Castañeda/);
  assert.match(ics, /SUMMARY:\[Día 2\] Bar Los Diamantes/);
  assert.match(ics, /END:VCALENDAR/);
});

test("v0.4.0 duplicateListAction and MapView routePoints polyline exist", () => {
  const listsSrc = readSrc("src/lib/actions/lists.ts");
  assert.match(listsSrc, /export async function duplicateListAction/);
  assert.match(listsSrc, /\(copia\)/);

  const mapSrc = readSrc("src/components/map/MapView.tsx");
  assert.match(mapSrc, /routePoints\?: Array<\[number, number\]>/);
  assert.match(mapSrc, /L\.polyline\(/);
});

test("v0.4.0 getTravelTimeEstimates always computes walk + drive and PlaceCard portals menus", async () => {
  const { getTravelTimeEstimates, formatDurationCompact } = await import(
    "../src/lib/route-order.ts"
  );
  assert.equal(formatDurationCompact(45), "45 min");
  assert.equal(formatDurationCompact(75), "1h 15m");
  assert.deepEqual(getTravelTimeEstimates(375), {
    walkMinutes: 5,
    driveMinutes: 1,
    walkText: "5 min",
    driveText: "1 min",
  });
  assert.deepEqual(getTravelTimeEstimates(6000), {
    walkMinutes: 80,
    driveMinutes: 12,
    walkText: "1h 20m",
    driveText: "12 min",
  });

  const placeCardSrc = readSrc("src/components/places/PlaceCard.tsx");
  assert.match(placeCardSrc, /createPortal\(/);
  assert.match(placeCardSrc, /getTravelTimeEstimates\(/);
});

test("v0.4.1 uses CSPRNG (crypto.getRandomValues) and eliminates Math.random in src/", async () => {
  const srcRoot = path.join(rootDir, "src");
  const offenders = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
        const content = fs.readFileSync(fullPath, "utf8");
        if (/\bMath\.random\s*\(/.test(content)) {
          offenders.push(path.relative(rootDir, fullPath));
        }
      }
    }
  }
  walk(srcRoot);
  assert.deepEqual(offenders, []);

  const { randomInt, randomHex } = await import("../src/lib/random.ts");
  assert.equal(randomInt(0), 0);
  assert.equal(randomInt(1), 0);
  assert.equal(randomInt(-5), 0);
  for (let k = 0; k < 50; k++) {
    const val = randomInt(7);
    assert.equal(Number.isInteger(val), true);
    assert.ok(val >= 0 && val < 7);
  }

  const hex = randomHex(6);
  assert.equal(hex.length, 12);
  assert.match(hex, /^[0-9a-f]{12}$/);

  const { generatePlaceIcsEvent } = await import("../src/lib/calendar.ts");
  const baseEvent = {
    title: "Prueba CSPRNG",
    startDate: new Date("2026-12-10T20:00:00.000Z"),
  };
  const icsA = generatePlaceIcsEvent(baseEvent);
  const icsB = generatePlaceIcsEvent(baseEvent);
  const uidA = icsA.match(/^UID:(.+)$/m)?.[1];
  const uidB = icsB.match(/^UID:(.+)$/m)?.[1];
  assert.ok(uidA);
  assert.ok(uidB);
  assert.match(uidA, /^gastromap-\d+-[0-9a-f]{12}@gastromap\.app$/);
  assert.match(uidB, /^gastromap-\d+-[0-9a-f]{12}@gastromap\.app$/);
  assert.notEqual(uidA, uidB);
});
