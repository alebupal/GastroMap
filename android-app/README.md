# GastroMap Android (`android-app/`)

Proyecto Capacitor aislado del servidor web/Docker de GastroMap.

> **Licencia:** Esta carpeta (`android-app/`) y las compilaciones de Google Play están sujetas a [LICENSE](./LICENSE) (*All rights reserved*), fuera de la licencia GPL-3.0 del servidor.

## Estructura
- `src/`: shell React/Vite dual (*Modo Local* 100 % offline + *Modo Servidor* remoto), incluyendo panel **Administrar** (`src/local/LocalAdminView.tsx`), documentación offline bajo demanda (`src/local/LocalDocsRoute.tsx`) y perfil local editable (`src/local/localProfile.ts`).
- `scripts/patch-android.mjs`: parcheo compartido (iconos, `WindowInsets`, `GastroMapStatusBar`, intents externos, `ACTION_SEND`, deep link `gastromap://import`, SDK 36 y R8), usado tanto por `scripts/build-aab.sh` como por GitHub Actions (`android-apk.yml`).
- `www/`: salida de compilación generada por `npm run build` (ignorada en Git).
- `package.json`: plugins nativos (`@capacitor-community/sqlite`, `@capacitor-community/admob`, `@revenuecat/purchases-capacitor`, `@capacitor/geolocation`).
- `.env.android.example`: plantilla de IDs de AdMob y RevenueCat (copiar a `.env.android`, nunca subir claves reales a Git).

## Versionado independiente (Android vs. Web)
- La app Android lleva su propia versión en [version.json](./version.json) (`versionName: "0.7.4"`, `versionCode: 705`) y [package.json](./package.json), independiente de la versión del servidor web (`../package.json`).
- En cada nueva subida a Google Play (`.aab` o APK), incrementa siempre `versionCode` en `version.json` (y `versionName` cuando proceda).
- `scripts/generate-runtime-config.mjs` inyecta automáticamente `appVersion` y `androidVersionCode` en `public/runtime-config.js`.

## Compilación
```bash
# Build web (genera www/)
npm run build

# Generar AAB firmado para Google Play
bash scripts/build-aab.sh
```
