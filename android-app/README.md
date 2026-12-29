# GastroMap Android (`android-app/`)

Proyecto Capacitor aislado del servidor web/Docker de GastroMap.

> **Licencia:** Esta carpeta (`android-app/`) y las compilaciones de Google Play están sujetas a [LICENSE](./LICENSE) (*All rights reserved*), fuera de la licencia `GPL-3.0-or-later` del servidor.

## Estructura
- `src/`: shell React/Vite dual (*Modo Local* 100 % offline + *Modo Servidor* remoto), incluyendo:
  - Panel **Administrar** (`src/local/LocalAdminView.tsx`) con pestañas:
    - **`Sitios`**: gestión y botón **Ver / Editar** por local (al borrar, pasan primero a la papelera).
    - **`Categorías y etiquetas`**: selector visual `CustomSelect` con iconos de Material Symbols y fusión con **Origen / Destino** apilados.
    - **`Salud`**: detección de sitios sin coordenadas, sin categoría, sin etiqueta, sin enlace de Maps o posibles duplicados (`< 50 m` o mismo nombre), además de la **Papelera** local (restaurar o vaciar).
    - **`Datos y backup`**: exportación e **Importar / Restaurar JSON** (sin duplicar sitios existentes).
    - **`APIs e IA`**: configuración en SQLite nativo (`gastromap_local.db`) tanto de **IA opcional multiproveedor** (`src/shims/actions/ai.ts`, con carga automática de modelos, prueba y control de gasto estimado) como de **Google Places API (New) BYOK** (`src/local/localGooglePlaces.ts`, con límite mensual `900`, contador de caché y guía paso a paso).
  - **Apunte rápido / Por completar** (`src/shims/actions/quick-notes.ts` + persistencia SQLite local y recepción de texto plano compartido desde otras apps) y **búsqueda combinada Photon + Nominatim** (`src/shims/actions/places.ts`).
  - **Menús y modales táctiles en móvil**: todos los menús contextuales y modales se abren desde abajo (*bottom-sheets*) con bloqueo de scroll del fondo y arrastre suave tipo persiana para cerrarlos.
  - **Documentación offline completa** (`src/local/LocalDocsRoute.tsx`): las 8 pestañas en ES/EN (`Documentación`, `Resumen`, `Cambios`, `Apoyar`, `Self-Hosting`, `Privacidad`, `Seguridad` y `Contribuir`) empaquetadas con `?raw`.
- `scripts/patch-android.mjs`: parcheo compartido (iconos, `WindowInsets`, `GastroMapStatusBar`, `setAllowedServerHost` para abrir tu servidor propio dentro del `WebView` sin saltar a Chrome, apertura de enlaces externos `http://`/`https://` en el navegador del sistema, `ACTION_SEND`, deep link `gastromap://import`, SDK 36 y R8), usado tanto por `scripts/build-aab.sh` como por GitHub Actions (`android-apk.yml`).
- `www/`: salida de compilación generada por `npm run build` (ignorada en Git).
- `package.json`: plugins nativos (`@capacitor-community/sqlite`, `@capacitor-community/admob`, `@revenuecat/purchases-capacitor`, `@capacitor/geolocation`).
- `.env.android.example`: plantilla de IDs de AdMob y RevenueCat (copiar a `.env.android`, nunca subir claves reales a Git).

## Versionado unificado (Web + Android + Landing)
- La versión está unificada en todo el repositorio mediante `scripts/bump-version.mjs` (fuente única: `../package.json`).
- En [version.json](./version.json) y [package.json](./package.json) se sincronizan automáticamente `versionName` y `versionCode`.
- Para subir versión desde la raíz del repositorio:
  ```bash
  npm run bump -- 0.9.3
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
