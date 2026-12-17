import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), "utf8");

test("Invitación a grupo: generateMetadata y opengraph-image con datos públicos del grupo", () => {
  const page = read("src/app/groups/join/[token]/page.tsx");
  const image = read("src/app/groups/join/[token]/opengraph-image.tsx");

  assert.match(page, /export async function generateMetadata/);
  assert.match(page, /summary_large_image/);
  assert.match(page, /groups\.og_title/);
  assert.match(image, /from "next\/og"/);
  assert.match(image, /getGroupInviteInfoAction/);
  assert.match(image, /1200/);
  assert.match(image, /630/);
});

test("Ficha compartida /p/[id]: imagen OG protegida por token firmado y enlazada en metadatos", () => {
  const page = read("src/app/p/[id]/page.tsx");
  const route = read("src/app/p/[id]/og/route.tsx");

  assert.match(page, /\/og\$\{s \?/);
  assert.match(page, /summary_large_image/);
  assert.match(route, /verifyPlaceShareToken/);
  assert.match(route, /isNull\(places\.deletedAt\)/);
  // La tarjeta no debe exponer notas privadas ni comentarios
  assert.doesNotMatch(route, /privateNotes|placeComments|userPlaces/);
});

test("Textos OG de invitación existen en es.json y en.json", () => {
  for (const file of ["src/locales/es.json", "src/locales/en.json"]) {
    const groups = JSON.parse(read(file)).groups;
    for (const key of ["og_title", "og_description", "og_headline", "og_invalid_headline", "og_invited_by"]) {
      assert.ok(groups[key], `${file} falta groups.${key}`);
    }
  }
});
