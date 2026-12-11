import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  dishNameSchema,
  normalizeDishName,
  sortDishesByVotes,
} from "../src/lib/dishes.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, "..");

test("normalizeDishName agrupa variantes con tildes, mayúsculas y espacios", () => {
  assert.equal(normalizeDishName("  Croquetas   de Cecina "), "croquetas de cecina");
  assert.equal(normalizeDishName("Tarta de Queso"), "tarta de queso");
  assert.equal(normalizeDishName("Jamón Ibérico"), "jamon iberico");
});

test("dishNameSchema valida longitud mínima y máxima", () => {
  assert.equal(dishNameSchema.safeParse("A").success, false);
  assert.equal(dishNameSchema.safeParse("   ").success, false);
  assert.equal(dishNameSchema.safeParse("X".repeat(121)).success, false);
  assert.equal(dishNameSchema.safeParse("Croquetas de cecina").success, true);
});

test("sortDishesByVotes ordena por votos descendente y fecha ascendente en empates", () => {
  const sorted = sortDishesByVotes([
    { name: "Tarta de queso", votesCount: 2, createdAt: "2026-12-01T10:00:00Z" },
    { name: "Croquetas de cecina", votesCount: 5, createdAt: "2026-12-02T10:00:00Z" },
    { name: "Bravas", votesCount: 2, createdAt: "2026-11-30T10:00:00Z" },
  ]);

  assert.deepEqual(
    sorted.map((d) => d.name),
    ["Croquetas de cecina", "Bravas", "Tarta de queso"]
  );
});

test("Esquema, migración 0022 y backup incluyen place_dishes y place_dish_votes", () => {
  const schema = fs.readFileSync(path.join(rootDir, "src/db/schema.ts"), "utf8");
  const migration = fs.readFileSync(path.join(rootDir, "drizzle/0022_place_dishes.sql"), "utf8");
  const backup = fs.readFileSync(path.join(rootDir, "src/app/api/admin/backup/route.ts"), "utf8");

  assert.match(schema, /export const placeDishes = pgTable/);
  assert.match(schema, /export const placeDishVotes = pgTable/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS "place_dishes"/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS "place_dish_votes"/);
  assert.match(backup, /"place_dishes"/);
  assert.match(backup, /"place_dish_votes"/);
});
