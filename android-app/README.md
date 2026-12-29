# GastroMap Android (`android-app/`)

Proyecto Capacitor aislado del servidor web/Docker de GastroMap.

> **Licencia:** Esta carpeta (`android-app/`) y las compilaciones de Google Play están sujetas a [LICENSE](./LICENSE) (*All rights reserved*), fuera de la licencia `GPL-3.0-or-later` del servidor.

## Estructura
- `src/`: shell React/Vite dual (*Modo Local* 100 % offline + *Modo Servidor* remoto), incluyendo:
  - Panel **Administrar** (`src/local/LocalAdminView.tsx`) con pestañas **`Salud`** (salud de datos y papelera), **`APIs e IA`** (`src/shims/actions/ai.ts` y `src/local/localGooglePlaces.ts` en SQLite nativo con límites, caché y gasto estimado), **Importar / Restaurar JSON**, y perfil local editable (`src/local/localProfile.ts`).
  - **Apunte rápido / Por completar** (`src/shims/actions/quick-notes.ts` + persistencia SQLite local y recepción de texto plano compartido desde otras apps) y **búsqueda combinada Photon + Nominatim** (`src/shims/actions/places.ts`).
  - **Documentación offline completa** (`src/local/LocalDocsRoute.tsx`): las 8 pestañas en ES/EN (`Documentación`, `Resumen`, `Cambios`, `Apoyar`, `Self-Hosting`, `Privacidad`, `Seguridad` y `Contribuir`) empaquetadas con `?raw`.
- `scripts/patch-android.mjs`: parcheo compartido (iconos, `WindowInsets`, `GastroMapStatusBar`, apertura de enlaces externos `http://`/`https://` en Chrome/navegador externo, `ACTION_SEND`, deep link `gastromap://import`, SDK 36 y R8), usado tanto por `scripts/build-aab.sh` como por GitHub Actions (`android-apk.yml`).
- `www/`: salida de compilación generada por `npm run build` (ignorada en Git).
- `package.json`: plugins nativos (`@capacitor-community/sqlite`, `@capacitor-community/admob`, `@revenuecat/purchases-capacitor`, `@capacitor/geolocation`).
- `.env.android.example`: plantilla de IDs de AdMob y RevenueCat (copiar a `.env.android`, nunca subir claves reales a Git).

## Versionado unificado (Web + Android + Landing)
- La versión está unificada en todo el repositorio mediante `scripts/bump-version.mjs` (fuente única: `../package.json`).
- En [version.json](./version.json) y [package.json](./package.json) se sincronizan automáticamente `versionName: "0.8.7"` y `versionCode: 807`.
- Para subir versión desde la raíz del repositorio:
  ```bash
  npm run bump -- 0.8.8
  npm run version:check
  ```
- `scripts/generate-runtime-config.mjs` inyecta automáticamente `appVersion` y `androidVersionCode` en `public/runtime-config.js`.

## Compilación
```bash
# Build web/móvil (genera www/)
npm run build

# Generar AAB firmado para Google Play
bash scripts/build-aab.sh
```
