#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ANDROID_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ANDROID_DIR"

ENV_FILE="$ANDROID_DIR/.env.android"
if [ ! -f "$ENV_FILE" ]; then
  echo "[-] Falta $ENV_FILE. Copia .env.android.example y rellena tus claves."
  exit 1
fi

KEYSTORE_PATH="${KEYSTORE_PATH:-/home/abueno/Proyectos/alebupal/apk-builder/keystore/gastromap-release.jks}"
KEY_ALIAS="${KEY_ALIAS:-gastromap}"
if [ ! -f "$KEYSTORE_PATH" ]; then
  echo "[-] No existe el keystore en: $KEYSTORE_PATH"
  echo "    Créalo primero con:"
  echo "    keytool -genkeypair -v -storetype PKCS12 -keystore \"$KEYSTORE_PATH\" -alias \"$KEY_ALIAS\" -keyalg RSA -keysize 2048 -validity 10000"
  exit 1
fi

if [ -z "${KEYSTORE_PASSWORD:-}" ]; then
  read -r -s -p "Contraseña del keystore ($KEYSTORE_PATH): " KEYSTORE_PASSWORD
  echo ""
fi
KEY_PASSWORD="${KEY_PASSWORD:-$KEYSTORE_PASSWORD}"

# Leer ADMOB_APP_ID y versión sin imprimir secretos
ADMOB_APP_ID="$(grep -E '^ADMOB_APP_ID=' "$ENV_FILE" | head -n1 | cut -d'=' -f2- | tr -d '"' | tr -d "'" | tr -d '\r')"
VERSION_NAME="$(node -e 'console.log(require("./version.json").versionName)')"
VERSION_CODE="$(node -e 'console.log(require("./version.json").versionCode)')"

if [ -z "$ADMOB_APP_ID" ] || [[ "$ADMOB_APP_ID" == *xxxx* ]]; then
  echo "[-] ADMOB_APP_ID no es válido en .env.android"
  exit 1
fi

echo "[*] Generando runtime-config.js y bundle web (v$VERSION_NAME / code $VERSION_CODE)..."
npm run prepare:config
npm run build

mkdir -p "$ANDROID_DIR/dist"
OUT_AAB="$ANDROID_DIR/dist/GastroMap-${VERSION_NAME}.aab"

AAB_IMAGE="gastromap-aab-builder:latest"
if ! docker image inspect "$AAB_IMAGE" >/dev/null 2>&1; then
  echo "[*] Preparando imagen Docker con Java 21 + Android SDK 35 (solo la primera vez)..."
  docker build -t "$AAB_IMAGE" -f "$SCRIPT_DIR/Dockerfile.aab" "$SCRIPT_DIR"
fi

echo "[*] Compilando AAB firmado con Docker ($AAB_IMAGE)..."
docker run --rm \
  -u 0 \
  -e HOST_UID="$(id -u)" \
  -e HOST_GID="$(id -g)" \
  -e ADMOB_APP_ID="$ADMOB_APP_ID" \
  -e VERSION_NAME="$VERSION_NAME" \
  -e VERSION_CODE="$VERSION_CODE" \
  -e KEY_ALIAS="$KEY_ALIAS" \
  -e KEYSTORE_PASSWORD="$KEYSTORE_PASSWORD" \
  -e KEY_PASSWORD="$KEY_PASSWORD" \
  -v "$ANDROID_DIR":/app \
  -v "$KEYSTORE_PATH":/keystore/release.jks:ro \
  -v "$ANDROID_DIR/dist":/out \
  -w /tmp \
  --entrypoint bash \
  "$AAB_IMAGE" -lc '
    set -euo pipefail
    WORK="/tmp/gm-aab-$$"
    mkdir -p "$WORK"
    cd "$WORK"
    cp -a /app/package.json /app/package-lock.json /app/capacitor.config.ts /app/version.json /app/assets /app/www "$WORK/"
    npm ci --no-audit --no-fund --loglevel=error
    npx cap add android
    npx cap sync android

    # 1. Parchear AndroidManifest.xml (AdMob, AD_ID, Location, Share Target, adjustResize)
    node -e '\''
      const fs = require("fs");
      const p = "android/app/src/main/AndroidManifest.xml";
      let xml = fs.readFileSync(p, "utf8");
      const admobId = process.env.ADMOB_APP_ID;
      if (!xml.includes("com.google.android.gms.ads.APPLICATION_ID")) {
        xml = xml.replace(
          "</application>",
          `    <meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="${admobId}" />\n    </application>`
        );
      }
      fs.writeFileSync(p, xml, "utf8");
    '\''

    # 1-5. Aplicar iconos, AndroidManifest (incluye deep link gastromap://import), styles, MainActivity, SDK 36, R8 y versión
    VERSION_NAME="$VERSION_NAME" VERSION_CODE="$VERSION_CODE" node /app/scripts/patch-android.mjs

    # 6. Configurar signingConfig release con /keystore/release.jks
    node -e '\''
      const fs = require("fs");
      const p = "android/app/build.gradle";
      let g = fs.readFileSync(p, "utf8");
      const signingBlock = `
    signingConfigs {
        release {
            storeFile file("/keystore/release.jks")
            storePassword System.getenv("KEYSTORE_PASSWORD")
            keyAlias System.getenv("KEY_ALIAS")
            keyPassword System.getenv("KEY_PASSWORD")
        }
    }
    buildTypes {`;
      g = g.replace(
        /buildTypes\s*\{\s*release\s*\{/,
        "buildTypes {\n        release {\n            signingConfig signingConfigs.release"
      );
      g = g.replace(/buildTypes\s*\{/, signingBlock);
      fs.writeFileSync(p, g, "utf8");
    '\''

    # 6. Compilar bundleRelease (.aab)
    cd android
    chmod +x gradlew
    ./gradlew bundleRelease --no-daemon
    cp app/build/outputs/bundle/release/app-release.aab "/out/GastroMap-${VERSION_NAME}.aab"
    chown "$HOST_UID:$HOST_GID" "/out/GastroMap-${VERSION_NAME}.aab"
  '

echo "✔ AAB firmado generado en: $OUT_AAB"
ls -lh "$OUT_AAB"
