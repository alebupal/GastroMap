#!/usr/bin/env node
/**
 * Sincroniza la versión de GastroMap desde `package.json` (fuente única de verdad)
 * hacia Android (`android-app/package.json`, `android-app/version.json`, `android-app/README.md`)
 * y los badges de `README_ES.MD` / `README.MD`.
 *
 * Fórmula determinista para Google Play:
 *   versionCode = major * 10000 + minor * 100 + patch
 *   Ej.: 0.8.3 -> 803, 0.8.4 -> 804, 0.9.0 -> 900, 1.0.0 -> 10000
 *
 * Uso:
 *   node scripts/bump-version.mjs 0.8.4    -> cambia a 0.8.4 y sincroniza todo
 *   node scripts/bump-version.mjs --sync   -> lee package.json y sincroniza el resto
 *   node scripts/bump-version.mjs --check  -> comprueba que todo coincide (usado en preflight)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const args = process.argv.slice(2);
const isCheck = args.includes("--check");
const isSync = args.includes("--sync") || args.length === 0;
const explicitVersion = args.find((a) => !a.startsWith("--"));

const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)$/;

function computeVersionCode(version) {
  const m = version.match(SEMVER_RE);
  if (!m) {
    throw new Error(`Versión semver inválida: "${version}". Usa formato X.Y.Z (ej. 0.8.4).`);
  }
  const major = Number(m[1]);
  const minor = Number(m[2]);
  const patch = Number(m[3]);
  if (minor >= 100 || patch >= 100) {
    throw new Error(`minor y patch deben ser < 100 para el cálculo de versionCode (${version}).`);
  }
  return major * 10000 + minor * 100 + patch;
}

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(rootDir, relPath), "utf8"));
}

function writeJsonIfChanged(relPath, obj) {
  const fullPath = path.join(rootDir, relPath);
  const next = `${JSON.stringify(obj, null, 2)}\n`;
  const prev = fs.readFileSync(fullPath, "utf8");
  if (prev !== next) {
    fs.writeFileSync(fullPath, next, "utf8");
    return true;
  }
  return false;
}

function replaceIfChanged(relPath, replacer) {
  const fullPath = path.join(rootDir, relPath);
  const prev = fs.readFileSync(fullPath, "utf8");
  const next = replacer(prev);
  if (prev !== next) {
    fs.writeFileSync(fullPath, next, "utf8");
    return true;
  }
  return false;
}

const rootPkg = readJson("package.json");
const targetVersion = explicitVersion || rootPkg.version;
const targetCode = computeVersionCode(targetVersion);

const androidVersion = readJson("android-app/version.json");
const androidPkg = readJson("android-app/package.json");

if (isCheck) {
  const problems = [];
  if (rootPkg.version !== targetVersion) problems.push(`package.json (${rootPkg.version})`);
  if (androidPkg.version !== targetVersion) problems.push(`android-app/package.json (${androidPkg.version} != ${targetVersion})`);
  if (androidVersion.versionName !== targetVersion) problems.push(`android-app/version.json versionName (${androidVersion.versionName} != ${targetVersion})`);
  if (androidVersion.versionCode !== targetCode) problems.push(`android-app/version.json versionCode (${androidVersion.versionCode} != ${targetCode})`);
  if (problems.length > 0) {
    console.error(`✖ Versiones desincronizadas:\n  - ${problems.join("\n  - ")}`);
    console.error("  Ejecuta: npm run version:sync");
    process.exit(1);
  }
  console.log(`✔ Versiones sincronizadas: v${targetVersion} (versionCode ${targetCode})`);
  process.exit(0);
}

if (!isSync && !explicitVersion) {
  process.exit(0);
}

const changed = [];

if (explicitVersion && rootPkg.version !== targetVersion) {
  rootPkg.version = targetVersion;
  if (writeJsonIfChanged("package.json", rootPkg)) changed.push("package.json");
}

if (androidPkg.version !== targetVersion) {
  androidPkg.version = targetVersion;
  if (writeJsonIfChanged("android-app/package.json", androidPkg)) changed.push("android-app/package.json");
}

if (androidVersion.versionName !== targetVersion || androidVersion.versionCode !== targetCode) {
  if (typeof androidVersion.versionCode === "number" && targetCode < androidVersion.versionCode) {
    console.warn(`⚠ Atención: el nuevo versionCode (${targetCode}) es menor que el actual (${androidVersion.versionCode}).`);
  }
  androidVersion.versionName = targetVersion;
  androidVersion.versionCode = targetCode;
  if (writeJsonIfChanged("android-app/version.json", androidVersion)) changed.push("android-app/version.json");
}

for (const readme of ["README_ES.MD", "README.MD"]) {
  if (
    replaceIfChanged(readme, (src) =>
      src.replace(/badge\/version-\d+\.\d+\.\d+-blue\.svg/g, `badge/version-${targetVersion}-blue.svg`)
    )
  ) {
    changed.push(readme);
  }
}

if (
  replaceIfChanged("android-app/README.md", (src) =>
    src.replace(
      /`versionName: "\d+\.\d+\.\d+"`, `versionCode: \d+`/g,
      `\`versionName: "${targetVersion}"\`, \`versionCode: ${targetCode}\``
    )
  )
) {
  changed.push("android-app/README.md");
}

if (
  replaceIfChanged("landing/index.html", (src) =>
    src
      .replace(/"softwareVersion": "\d+\.\d+\.\d+"/g, `"softwareVersion": "${targetVersion}"`)
      .replace(/v\d+\.\d+\.\d+(?=\s·\s(?:Web|Para|For|GPL))/g, `v${targetVersion}`)
  )
) {
  changed.push("landing/index.html");
}

if (
  replaceIfChanged("landing/script.js", (src) =>
    src.replace(/"hero\.badge": "v\d+\.\d+\.\d+/g, `"hero.badge": "v${targetVersion}`)
  )
) {
  changed.push("landing/script.js");
}

if (
  replaceIfChanged("landing/layout.js", (src) =>
    src.replace(/var APP_VERSION = "v\d+\.\d+\.\d+"/g, `var APP_VERSION = "v${targetVersion}"`)
  )
) {
  changed.push("landing/layout.js");
}

for (const subpage of [
  "landing/docs.html",
  "landing/privacy.html",
  "landing/terms.html",
  "landing/view.html",
  "landing/sponsors.html",
]) {
  if (
    replaceIfChanged(subpage, (src) =>
      src.replace(/v\d+\.\d+\.\d+(?=\s·\s(?:Web|GPL))/g, `v${targetVersion}`)
    )
  ) {
    changed.push(subpage);
  }
}

if (changed.length === 0) {
  console.log(`✔ Ya todo sincronizado en v${targetVersion} (versionCode ${targetCode})`);
} else {
  console.log(`✔ Sincronizado a v${targetVersion} (versionCode ${targetCode}): ${changed.join(", ")}`);
  if (explicitVersion) {
    console.log("  Recuerda actualizar CHANGELOG_ES.MD, CHANGELOG.MD y (si hay novedades visibles) src/lib/whats-new.ts.");
  }
}
