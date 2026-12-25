# GastroMap — Guía Rápida para Agentes de IA y Desarrolladores

> **Propósito:** Esta guía permite a cualquier IA o desarrollador localizar de inmediato los archivos clave, comprender el flujo de datos y ejecutar comandos sin perder tiempo explorando el repositorio.

---

## ⚡ Regla de Oro de Ejecución
Ejecutar siempre los comandos desde el directorio del proyecto `GastroMap`:
```bash
# Directamente en la raíz del proyecto GastroMap:
npm test
npx tsc -p tsconfig.json --noEmit

# O si te encuentras en un directorio superior:
cd GastroMap && <comando>
```

### Comandos Frecuentes
- **Checklist completo pre-release (obligatorio antes de subir versión):** `npm run preflight`
- **Subir y unificar versión (Web + Android + READMEs + `versionCode`):** `npm run bump -- X.Y.Z` (`versionCode = major*10000 + minor*100 + patch`; `android-app` `prebuild` lo sincroniza automáticamente y `preflight` ejecuta `npm run version:check`).
- **Auditoría estática de seguridad (CodeQL local):** `npm run security:check`
- **Comprobación de tipos TypeScript:** `npx tsc -p tsconfig.json --noEmit`
- **Tests unitarios:** `npm test`
- **Verificar traducciones:** `npm run i18n:check`
- **Exportar traducciones a CSV:** `npm run i18n:export`
- **Importar traducciones desde CSV:** `npm run i18n:import`
- **Build de producción Next.js:** `npm run build`
- **Desarrollo:** `npm run dev`

---

## 🔁 Regla Estricta de Paridad Dual (Modo Local ↔ Modo Servidor)
> ⚠️ **REGLA OBLIGATORIA:** GastroMap funciona de forma dual: **Modo Servidor** (web/Docker + PostgreSQL en `src/`) y **Modo Local** (app Android offline en `android-app/`).
> - Todo cambio funcional, de UI o de contrato de datos DEBE aplicarse y mantenerse sincronizado en **ambos modos**.
> - Si se modifica una firma o el valor de retorno de una Server Action en `src/lib/actions/*`, actualizar **inmediatamente** su shim correspondiente en `android-app/src/shims/actions/*` (y `android-app/src/local/*` si aplica).
> - Las funciones exclusivas de servidor (usuarios, invitaciones, auditoría, votaciones/encuestas, grupos colaborativos, guías públicas con slug y configuración global) deben ocultarse limpiamente en Modo Local mediante `useAppMode()` / `app-capabilities.ts`, nunca dejarlas rotas.
> - Tras cualquier cambio compartido o en `android-app/`, comprobar también `cd android-app && npm run build`.

---

## 🛡️ Comprobaciones Locales Obligatorias Pre-Release (Seguridad / CodeQL)
> ⚠️ **REGLA OBLIGATORIA:** Antes de fusionar en `main` o publicar cualquier tag/release (`vX.Y.Z`), ejecutar **siempre** en local:
> ```bash
> npm run preflight
> ```
> Este comando encadena en orden: `npm run i18n:check`, `npm run security:check`, `npx tsc -p tsconfig.json --noEmit`, `npm run lint -- --quiet` y `npm test`.
> Si se han actualizado dependencias en `package.json` / `package-lock.json`, revisar también `npm audit --omit=dev`.

Reglas estáticas verificadas por `npm run security:check` para prevenir alertas de **GitHub CodeQL** antes de publicar:
- **Aleatoriedad segura (`CWE-338`):** Prohibido usar `Math.random()` en `src/`; usar `randomInt` / `randomHex` de `@/lib/random` (`globalThis.crypto.getRandomValues`, compatible con HTTP/HTTPS y Node.js).
- **Inyección / XSS (`CWE-079`, `CWE-094`, `CWE-078`, `CWE-089`):** Prohibido `dangerouslySetInnerHTML`, `innerHTML`/`outerHTML`, `document.write()`, `eval()`, `new Function()`, `child_process`, `sql.raw()` y URLs `javascript:`.
- **Criptografía y secretos (`CWE-327`, `CWE-295`, `CWE-798`):** Prohibido `md5`/`sha1` en `createHash`, `rejectUnauthorized: false` / `NODE_TLS_REJECT_UNAUTHORIZED` y claves privadas o tokens embebidos en el código.

---

## 🔀 Flujo de Ramas y Releases (Git Flow)
- **`main`**: Rama estable de producción. Cada release publicada lleva su tag `vX.Y.Z` (+ GitHub Release, que dispara `docker-image-releases.yml`).
- **Banner de Novedades (`src/lib/whats-new.ts`):** Al preparar cada nueva versión, actualizar `LATEST_RELEASE_HIGHLIGHT` (`version` y `summary` en `es`/`en`, 1–2 líneas orientadas al usuario) **solo si hay novedades visibles**. Si solo hay fixes internos o ajustes técnicos, dejarlo sin tocar para no mostrar un aviso innecesario.
- **No subir cambios sueltos sin versión:** Nunca hacer `git push` de cambios a `origin/main` sin haberlos asociado a una versión y sin confirmación explícita del usuario.
- **`dev`**: Rama de integración continua y pruebas (puede contener `tasks/*` en evaluación que aún no saldrán en la próxima release).
- **`tasks/<nombre-funcionalidad>`**:
  - ⚠️ **REGLA OBLIGATORIA:** Cada rama `tasks/*` debe nacer **siempre desde `main`** (o desde la rama `release/X.Y.Z` activa si depende de ella), **NUNCA desde `dev`**, para evitar arrastrar a producción funcionalidades experimentales de `dev`.
  - Para probar una tarea integrada con el resto, se mergea `tasks/<nombre>` → `dev`.
- **`release/X.Y.Z`** (ej. `release/0.5.2`):
  - Nace **desde `main`** (limpia, sin contenido no aprobado de `dev`).
  - Se mergean en ella **únicamente** las ramas `tasks/*` aprobadas para esa versión.
  - En esta rama se realiza el *bump* de versión (`package.json`, `README_ES.MD`, `README.MD`, `CHANGELOG_ES.MD`, `CHANGELOG.MD`, `landing/*`, `SECURITY.md` si cambia versión menor) y se ejecuta obligatoriamente `npm run preflight`.
- **Cierre de release y limpieza:**
  1. Mergear `release/X.Y.Z` → **`main`**, crear el tag `vX.Y.Z` y publicar la Release en GitHub.
  2. Mergear `release/X.Y.Z` → **`dev`** para sincronizar la versión y los últimos ajustes de QA.
  3. Eliminar la rama `release/X.Y.Z` y las ramas `tasks/*` ya publicadas.
- **`hotfix/X.Y.Z`**: Para arreglos urgentes en producción; nace desde `main` y, tras validarse con `npm run preflight`, se mergea a `main` (con tag) y a `dev`.

---

## 🎨 Sistema de Diseño Obligatorio (`DESIGN.md`)
> ⚠️ **REGLA VISUAL:** Antes de crear o modificar cualquier componente, vista, modal o botón, lee y sigue obligatoriamente [**DESIGN.md**](DESIGN.md) (logotipo oficial `GastroMapLogo`, paleta unificada `orange-600` `#ea580c`, superficies `#faf8ff` / `#0b1120`, tipografía `Plus Jakarta Sans`, iconos Material Symbols, radios `rounded-full` / `rounded-2xl` / `rounded-3xl` y patrón de modales `z-[1100]`).

---

## 🗺️ Mapa de Archivos Clave

### 1. Interfaz de Usuario y Vistas Principales (`src/components/`)
| Componente | Ruta | Descripción |
|---|---|---|
| **Explorador Principal** | `src/components/places/PlacesExplorer.tsx` | Vista central con mapa Leaflet, listado filtrable, paginación, filtros de países/ciudades y accesos directos. |
| **Ficha de Sitio** | `src/components/places/PlaceCard.tsx` | Tarjeta individual con fotos, notas, estado, ocasiones, tags, favoritos y comentarios. |
| **Nuevo Sitio** | `src/components/places/NewPlaceForm.tsx` | Formulario de alta con autocompletado por enlace de Google Maps. |
| **Edición de Sitio** | `src/components/places/EditPlaceModal.tsx` | Modal para editar nombre, notas, ocasiones, tags, teléfono, web y visibilidad de un sitio. |
| **Selector de Ubicación** | `src/components/places/LocationPicker.tsx` | Buscador OpenStreetMap/Nominatim, selector de país y selector INE de provincias/municipios españoles. |
| **Selector de Ocasiones** | `src/components/places/OccasionPicker.tsx` | Selector con buscador para planes/ocasiones (ej. Tapear, Comer, Copas). |
| **Selector de Etiquetas** | `src/components/places/TagInput.tsx` | Entrada de tags con autocompletado y creación al vuelo. |
| **Mapa Interactivo** | `src/components/map/MapContainerWrapper.tsx` y `LeafletMap.tsx` | Integración dinámica de Leaflet con clustering y marcadores geolocalizados. |

### 2. Panel de Administración (`src/components/admin/`)
| Componente | Ruta | Descripción |
|---|---|---|
| **Dashboard Admin** | `src/components/admin/AdminDashboard.tsx` | Contenedor con pestañas administrativas. |
| **Tabla de Sitios** | `src/components/admin/PlacesTableManager.tsx` | Gestión masiva de sitios, filtros, fusión de duplicados y borrado. |
| **Gestión de Usuarios** | `src/components/admin/UsersManager.tsx` | Alta, roles, estado, cambio de idioma e invitaciones. |
| **Taxonomía** | `src/components/admin/TaxonomyManager.tsx` | Gestión de categorías/ocasiones y etiquetas. |
| **Configuración & Backup** | `src/components/admin/SettingsManager.tsx` | Descarga y restauración de backup completo en formato JSON de la BD. |
| **Sitios Demo** | `src/components/admin/DemoPlacesManager.tsx` | Botón para sembrar los 50 restaurantes demo de la comunidad. |

### 3. Perfil y Grupos Privados (`src/components/profile/`)
| Componente | Ruta | Descripción |
|---|---|---|
| **Perfil de Usuario** | `src/components/profile/EditProfileModal.tsx` | Edición de nombre, usuario, contraseña e idioma preferido (`es`/`en`). |
| **Grupos Privados** | `src/components/profile/GroupsModal.tsx` | Creación de grupos (ej. Amigos, Pareja), gestión de miembros y enlaces de invitación. |

---

## 💾 Capa de Datos y Backend

### 1. Esquema de Base de Datos (`src/db/schema.ts`)
- **`users`:** `id`, `username`, `email`, `name`, `passwordHash`, `role`, `status`, `locale` (`es` \| `en`).
- **`places`:** `id`, `name`, `address`, `city` (`"Ciudad, País"`), `latitude`, `longitude`, `googleMapsUrl`, `priceRange`, `notes`, `website`, `phone`, `communityPublished`, `createdById`.
- **`occasions`** y **`placeOccasions`**: Planes/categorías (`tapear`, `comer`, etc.).
- **`tags`** y **`placeTags`**: Etiquetas normalizadas (`pescaitofrito`, `michelin`, etc.).
- **`userPlaces`**: Interacciones privadas del usuario (favorito, estado `visited`/`pending`, notas privadas, puntuación).
- **`placeComments`**: Comentarios colaborativos entre usuarios.
- **`sharingGroups`** y **`sharingGroupMembers`**: Grupos privados de compartición.
- **`placeGroupAccess`**: Acceso de sitios compartidos con grupos específicos.
- **`savedFilters`**: Filtros guardados personalizados por usuario.

### 2. Server Actions (`src/lib/actions/`)
- **`places.ts`:** `createPlaceAction`, `updatePlaceAction`, `deletePlaceAction`, `toggleFavoriteAction`, `parseUrlAction`.
- **`auth.ts`:** `loginAction`, `logoutAction`, `updateMyProfileAction`, `setupAdminAction`.
- **`admin.ts`:** `adminUpdateUserAction`, `adminCreateUserAction`, `adminDeleteUserAction`.
- **`groups.ts`:** `createGroupAction`, `deleteGroupAction`, `createGroupInviteAction`, `joinGroupByInviteAction`.
- **`seed.ts`:** `seedDemoPlacesAction` (carga 50 sitios del mundo, usuarios demo, grupos demo y filtros).
- **`backup` API:** `src/app/api/admin/backup/route.ts` (GET exporta JSON completo, POST restaura JSON).

---

## 📝 Regla Estricta de Documentación (.MDs) ante Cambios o Novedades
> ⚠️ **REGLA OBLIGATORIA:** Cada vez que se desarrolle una nueva funcionalidad, se modifique el comportamiento existente o se añada una mejora visible, **ES OBLIGATORIO ACTUALIZAR LOS ARCHIVOS .MD**:
>
> 1. **`CHANGELOG_ES.MD` y `CHANGELOG.MD`**: Registrar los cambios detallados en su versión correspondiente (`[X.Y.Z]`), **siempre separados claramente en `### 🌐 Web / Servidor (Docker)` y `### 📱 App Android`** (y `### 🎨 Landing y Visor` cuando aplique), tanto en español como en inglés.
> 2. **`README_ES.MD`, `README.MD` y `SECURITY.md`**: Resumen público de lo que hace la aplicación para quien la descubra en GitHub (**sin detalles técnicos de implementación interna**) y actualizar obligatoriamente el badge `version-X.Y.Z-blue.svg` en ambos README (además de la línea soportada `0.X.x` en `SECURITY.md` cuando cambie de versión menor).
> 3. **`DOCUMENTACION.MD` y `DOCUMENTATION.MD`**: Guía y manual completo sobre **cómo usar la web**, flujos de trabajo, pantallas, importación/exportación y administración, enfocado en el uso práctico del usuario y administrador (sin tecnicismos de código fuente).

---

## 🌐 Internacionalización Obligatoria (i18n)
> ⚠️ **REGLA ESTRICTA:** Siempre que se añada o modifique cualquier texto, botón, mensaje, diálogo, tooltip o elemento visible de la interfaz, **DEBE AÑADIRSE OBLIGATORIAMENTE EN AMBOS IDIOMAS** (`src/locales/es.json` y `src/locales/en.json`) y sincronizarse en `src/locales/translations.csv` ejecutando `npm run i18n:export`. Nunca dejar textos literales hardcodeados en los componentes.

- **Archivos fuente:** `src/locales/es.json` y `src/locales/en.json`.
- **Sincronización:** `npm run i18n:export` actualiza `src/locales/translations.csv`.
- **Consistencia:** Mantener siempre las mismas claves en `es.json` y `en.json`. Ejecutar `npm run i18n:check` para verificar 0 faltantes.
- **Uso en componentes cliente:**
  ```tsx
  import { useT } from "@/lib/i18n/client";
  const { t, locale } = useT();
  <span>{t("places.all")}</span>
  ```

---

## 📍 Manejo de Ubicación y Países
- **`src/data/worldCountries.ts`:** Catálogo de más de 100 países con código ISO, bandera y nombres en español e inglés.
- **`src/data/spanishLocations.ts`:** Provincias y municipios de España según el INE.
- **`src/lib/location.ts`:**
  - `parseCityCountry(rawCity)`: Extrae `{ city, country }` reconociendo formatos como `"Granada, España"` o `"Nueva York, Estados Unidos"`.
  - `formatCityCountry(city, country)`: Normaliza el guardado.
  - `findCountry(query)`: Resuelve país y bandera por nombre o código.
