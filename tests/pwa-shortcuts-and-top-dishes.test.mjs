import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, "..");

test("manifest.json define shortcuts PWA y PlacesExplorer soporta ?random=1 y ?polls=1", () => {
  const manifestRaw = fs.readFileSync(path.join(rootDir, "public/manifest.json"), "utf8");
  const manifest = JSON.parse(manifestRaw);

  assert.ok(Array.isArray(manifest.shortcuts) && manifest.shortcuts.length >= 3);
  const urls = manifest.shortcuts.map((s) => s.url);
  assert.ok(urls.includes("/new"));
  assert.ok(urls.includes("/?random=1"));
  assert.ok(urls.includes("/?polls=1"));

  const explorer = fs.readFileSync(
    path.join(rootDir, "src/components/places/PlacesExplorer.tsx"),
    "utf8"
  );
  assert.match(explorer, /params\.get\("polls"\)\s*===\s*"1"/);
  assert.match(explorer, /params\.get\("random"\)\s*===\s*"1"/);
});

test("StatsModal y stats.ts incluyen el ranking topDishes", () => {
  const statsAction = fs.readFileSync(path.join(rootDir, "src/lib/actions/stats.ts"), "utf8");
  const statsModal = fs.readFileSync(
    path.join(rootDir, "src/components/stats/StatsModal.tsx"),
    "utf8"
  );

  assert.match(statsAction, /export interface TopDishStat/);
  assert.match(statsAction, /topDishes:\s*TopDishStat\[\]/);
  assert.match(statsAction, /placeDishes/);
  assert.match(statsAction, /placeDishVotes/);
  assert.match(statsModal, /stats\.topDishes/);
  assert.match(statsModal, /gastromap:focus-place/);
});
