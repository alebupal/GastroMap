import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  pushSubscriptionPayloadSchema,
  urlBase64ToUint8Array,
} from "../src/lib/push-validation.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, "..");

test("pushSubscriptionPayloadSchema exige endpoint HTTPS y claves válidas", () => {
  const valid = pushSubscriptionPayloadSchema.safeParse({
    endpoint: "https://fcm.googleapis.com/fcm/send/abc123",
    keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" },
    notifyNewPlace: true,
    notifyNewPoll: false,
  });
  assert.equal(valid.success, true);

  const insecure = pushSubscriptionPayloadSchema.safeParse({
    endpoint: "http://evil.example.com/push",
    keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2", auth: "tBHItJI5svbp" },
  });
  assert.equal(insecure.success, false);
});

test("urlBase64ToUint8Array convierte clave VAPID base64url sin errores", () => {
  const arr = urlBase64ToUint8Array("SGVsbG8td29ybGRf");
  assert.ok(arr instanceof Uint8Array);
  assert.ok(arr.length > 0);
});

test("Esquema, migración 0023, SW y triggers de grupo para Web Push están conectados", () => {
  const schema = fs.readFileSync(path.join(rootDir, "src/db/schema.ts"), "utf8");
  const migration = fs.readFileSync(path.join(rootDir, "drizzle/0023_web_push.sql"), "utf8");
  const sw = fs.readFileSync(path.join(rootDir, "public/sw.js"), "utf8");
  const polls = fs.readFileSync(path.join(rootDir, "src/lib/actions/polls.ts"), "utf8");
  const places = fs.readFileSync(path.join(rootDir, "src/lib/actions/places.ts"), "utf8");

  assert.match(schema, /export const pushSubscriptions = pgTable/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS "push_subscriptions"/);
  assert.match(sw, /addEventListener\("push"/);
  assert.match(sw, /addEventListener\("notificationclick"/);
  assert.match(polls, /sendPushNotificationToGroup/);
  assert.match(places, /sendPushNotificationToGroup/);
});
