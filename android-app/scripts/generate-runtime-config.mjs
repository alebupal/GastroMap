#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const androidDir = path.resolve(import.meta.dirname, "..");
const repoRoot = path.resolve(androidDir, "..");
const candidates = [
  path.join(androidDir, ".env.android"),
  path.join(repoRoot, ".env.android"),
];

const envValues = {};
for (const filePath of candidates) {
  if (!fs.existsSync(filePath)) continue;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    const value = line.slice(eqIndex + 1).trim().replace(/^['"]|['"]$/g, "");
    envValues[key] = value;
  }
  break;
}

const versionFile = path.join(androidDir, "version.json");
const androidVersion = fs.existsSync(versionFile)
  ? JSON.parse(fs.readFileSync(versionFile, "utf8"))
  : { versionName: "0.6.0", versionCode: 600 };

const runtimeConfig = {
  appVersion: androidVersion.versionName,
  androidVersionCode: androidVersion.versionCode,
  // Interruptor de anuncios/compras: desactivado por defecto (app 100 % gratuita).
  // Para reactivarlos, define ADS_ENABLED=true en .env.android o en el entorno.
  adsEnabled:
    String(envValues.ADS_ENABLED || process.env.ADS_ENABLED || "false").toLowerCase() === "true",
  admobAppId: envValues.ADMOB_APP_ID || process.env.ADMOB_APP_ID || "",
  admobBannerId: envValues.ADMOB_BANNER_ID || process.env.ADMOB_BANNER_ID || "",
  revenueCatAndroidKey:
    envValues.REVENUECAT_ANDROID_API_KEY || process.env.REVENUECAT_ANDROID_API_KEY || "",
  entitlementId:
    envValues.GASTROMAP_AD_FREE_ENTITLEMENT ||
    process.env.GASTROMAP_AD_FREE_ENTITLEMENT ||
    "ad_free",
};

const outPath = path.join(androidDir, "public", "runtime-config.js");
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(
  outPath,
  `window.GASTROMAP_ANDROID_CONFIG = ${JSON.stringify(runtimeConfig, null, 2)};\n`,
  "utf8"
);
console.log(`✔ Configuración Android generada en ${outPath}`);
