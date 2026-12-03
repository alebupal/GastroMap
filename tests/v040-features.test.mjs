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
  assert.match(text, /GastroMap v0\.4\.0/);
});
