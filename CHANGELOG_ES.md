# Registro de Cambios GastroMap

Todos los cambios notables de este proyecto serán documentados en este archivo.

El formato se basa en [Keep a Changelog](https://keepachangelog.com/es-ES/1.0.0/)
y este proyecto se adhiere a [Versionado Semántico (SemVer)](https://semver.org/lang/es/).

## [0.9.15] - 2027-01-02

### 🌐 Web / Servidor (Docker)
- **QR e invitaciones corregidas y con trazabilidad (`GroupAdminDashboard.tsx`, `InviteManager.tsx`, `GroupsModal.tsx`, `groups.ts`, `auth.ts`, `schema.ts`, `migrate.ts`)**:
  - Corregido el botón QR en el panel de administración de grupo (`<InviteQrModal>` estaba montado solo dentro de *Ajustes* en lugar de fuera de las pestañas).
  - Corregido el cálculo de usos ilimitados (`maxUses === null`) y enlaces sin caducidad (`neverExpires`), que se marcaban falsamente como agotados/expirados tras el primer uso y provocaban que la tarjeta Open Graph al compartir mostrara *invitación expirada*.
  - Añadido registro de quién canjea cada invitación: columna `used_by_id` en `invitations` (*«Usada por @usuario el DD/MM/YYYY»* en `/admin`) y tabla `group_invitation_uses` (muestra los `@usuario` que entraron por cada enlace tanto en `/group-admin` como en *Mis grupos*).
  - Añadido botón QR también en las invitaciones de plataforma (`/admin` → `InviteManager.tsx`).
- **Platos estrella en guías públicas (`lists.ts`, `PublicGuideView.tsx`)**: `getPublicGuideBySlug` expone ahora el top 3 de platos recomendados (`topDishes`) por parada en `/guide/[slug]` y los incluye también en la imagen *Story* cuando no hay nota de itinerario.
- **Vaciar papelera y diálogos propios (`ConfirmDialog.tsx`, `TrashPlacesPanel.tsx`, `PlaceCard.tsx`, `ListsModal.tsx`, `GroupPollsModal.tsx`, `InviteManager.tsx`)**:
  - Nuevo componente reutilizable `<ConfirmDialog>` (claro/oscuro, `role="dialog"`, `aria-modal="true"`, cierre con `Escape`) que sustituye los `confirm()` nativos en borrar sitio, borrar lista, borrar votación, revocar/borrar invitación y vaciar papelera.
  - Añadido botón *«Vaciar papelera»* con modal de confirmación en `TrashPlacesPanel.tsx`.
- **Banner móvil oculto en invitaciones (`MobileInstallBanner.tsx`)**: no se muestra en `/invite/*` ni `/groups/join/*` para no distraer durante el registro o aceptación.
- **Seguridad CodeQL y CI (`ci.yml`, `docker-image-*.yml`, `osm-suggestions.ts`, `ai/client.ts`, `ai/web-search.ts`)**:
  - Añadido `permissions: { contents: read }` en `.github/workflows/ci.yml` y actualizadas `docker/setup-buildx-action@v4` y `docker/login-action@v4`.
  - Las coordenadas de sesgo de búsqueda en `osm-suggestions.ts` se guardan solo en memoria (sin `localStorage`).
  - Endurecida la validación y reconstrucción de URLs antes de `fetch` en `ai/client.ts` y `ai/web-search.ts`.

### 📱 App Android
- **Paridad de diálogos y guías**: al compartir el mismo código de interfaz, la app móvil hereda los nuevos modales `<ConfirmDialog>`, el QR de invitaciones y el botón *«Vaciar papelera»*.

### 🧭 Landing y Visor Web (`landing/`)
- **Servicio de pago de instalación y soporte (`index.html`, `script.js`, `styles.css`)**: nueva tarjeta bajo `#deploy` aclarando que el software es gratuito/open-source y ofreciendo soporte/instalación de pago con enlace a Telegram y botón de correo ofuscado en JavaScript (sin exponer la dirección en HTML estático) y cuerpo pre-rellenado en `es`/`en`.
- **Botón *«Abrir ruta en Google Maps»* en el visor sin servidor (`view.html`, `view.js`)**: aparece automáticamente cuando la lista compartida tiene 2 o más paradas con coordenadas.

## [0.9.14] - 2027-01-01

### 🌐 Web / Servidor (Docker)
- **Modal de confirmación propio en Papelera (`TrashPlacesPanel.tsx`)**: sustituido el `confirm()` nativo al eliminar definitivamente un sitio por un modal integrado con soporte claro/oscuro, `role="dialog"`, `aria-modal="true"` y cierre con `Escape`. Corregido además el contador total de paginación al filtrar en la papelera.
- **Editor de sinónimos a ancho completo en móvil (`TaxonomyManager.tsx`)**: movido debajo de la fila de la etiqueta para que el campo de texto ocupe todo el ancho disponible con mejor tamaño y botones alineados (`Sugerir con IA`, `Cancelar`, `Guardar`).

### 📱 App Android
- **Corrección visual en diálogos nativos y puntero de texto (`patch-android.mjs`)**: eliminado `android:background="@drawable/splash"` del tema `AppTheme.NoActionBarLaunch`, añadido `postSplashScreenTheme`, forzado `setTheme(R.style.AppTheme_NoActionBar)` en `MainActivity.onCreate()` y definidos `colorPrimary`/`colorAccent`/`colorControlActivated` (`#ea580c`) y `android:alertDialogTheme` en claro, oscuro y API 35+.

## [0.9.13] - 2027-01-01

### 🌐 Web / Servidor (Docker)
- **Endurecimiento integral de seguridad (Auditoría Rondas 1 y 2)**:
  - Cerrado IDOR en `mergePlacesAction` (comprobación de papelera, dueño en mapas personales y `canDelete` sobre el duplicado).
  - Protección SSRF reforzada (`ssrf.ts`, `config.ts`): bloqueo de IPv6-mapped hex (`::ffff:a9fe:*`), `0.0.0.0`, rango link-local `fe80::/10`, resolución DNS previa *fail-closed* y lista explícita `AI_ALLOWED_INTERNAL_HOSTS`.
  - Rate limiting blindado (`rate-limit.ts`, `ai.ts`, `users.ts`): `X-Real-IP` / `X-Forwarded-For` solo si `TRUST_PROXY=true`, buckets separados IP vs. cuenta, límite por usuario en todas las acciones de IA y en cambio de contraseña.
  - Permisos de grupo y demo bloqueada: comprobación de `canEdit` en `groupIntoPlaceId`, membresía activa para creadores en encuestas/apuntes/platos, `canManageList` en mutaciones de listas, lista blanca de claves en `saveSettingAction`, tope real por stream en `POST /api/admin/backup`, protección completa con `demoConfig.locked`, reclamación atómica SQL de invitaciones, revocación de sesiones al cambiar contraseña/rol y API key de Gemini por cabecera `x-goog-api-key`.
  - `docker-compose.yml`: añadido `no-new-privileges:true` en todos los servicios y exigido `SEARXNG_SECRET` en el perfil `websearch`.
- **Integridad de datos y rendimiento**:
  - Fusión de duplicados y encuestas envueltas en `db.transaction`, migrando platos estrella («Qué pedir») y sus votos sin perderlos.
  - Mapa Leaflet optimizado (`MapView.tsx`, `PlacesExplorer.tsx`): elimina recálculos innecesarios al pasar el ratón, conecta la polilínea de ruta en listas/guías públicas y edita fichas sin recarga dura (`router.refresh()`).
  - Carga más rápida: `Plus Jakarta Sans` con `next/font/google`, `hasUsers` cacheado en memoria, comentarios acotados en SSR, exclusión de sitios en papelera en listas/taxonomía/estadísticas, polling de encuestas pausado con pestaña oculta y carga bajo demanda de PDF/Story/filtro IA.
- **Funcionalidad, UX y accesibilidad**:
  - Corregida búsqueda natural IA por ciudad, hidratación de ciudad/precio/etiquetas desde «Completar con IA» en Notas Rápidas, guardado en lote real (`createQuickNotesBatchAction`), buscador rápido en la Papelera (`TrashPlacesPanel.tsx`), etiquetas en planificador IA de listas y correcciones en Modo Indecisión (`RandomPickerModal.tsx`).
  - Accesibilidad centralizada (`BottomSheet.tsx`): `role="dialog"`, `aria-modal="true"` y cierre con tecla `Escape` en todos los modales.

### 📱 App Android
- **Compatibilidad Google Play SDK 35/36 y 100 % offline**:
  - Eliminados avisos Edge-to-Edge de Google Play Console (`values-v35/styles.xml`, protección `SDK_INT < 35`, `SystemBars.insetsHandling: "disable"`).
  - Migración a `OnBackPressedDispatcher` moderno (sin interferir en el cierre de modales de Modo Local) y fuentes/iconos (`Plus Jakarta Sans` y `Material Symbols`) empaquetados localmente sin depender de Google Fonts CDN.
  - Validación de origen confiable (`isTrustedWebOrigin`) en el puente `GastroMapFiles` y fallback seguro de descarga para Android 7–9 (API < 29).
- **Backup v3 completo, SQLite seguro y apertura nativa de `.gastromap`**:
  - Exportación y restauración JSON v3 completa en Modo Local: incluye sitios (con `id`, `notes`, `privateNotes`, `isClosed`, `extraLocations` y platos), listas (remapeando IDs), filtros guardados, apuntes rápidos, ocasiones y etiquetas con sinónimos.
  - Cola serializada de escrituras en `localSqlite.ts` con aviso de error y migración completa de todas las claves persistentes.
  - Lectura real de archivos `.gastromap` (`content://` y `file://`) al abrirlos desde WhatsApp, Telegram o el gestor de archivos de Android.
- **Paridad dual y arranque mucho más rápido**:
  - Implementados CRUD real de multisede (`extraLocations`), `getTrashPlacesAction`, `bulkDeletePlacesAction`, `googlePlaceId` + detección local de duplicados, `getUserStatsAction(year)`, `createQuickNotesBatchAction`, `useSearchParams()` reactivo e idioma dinámico en Modo Local.
  - Bundle inicial dividido: `LocalGastroMapShell` y `en.json` con carga perezosa, `spanishProvincesMunicipalities.json` en chunk propio y documentación `.md` cargada bajo demanda (`LocalDocsRoute` pasa de ~395 kB a ~24 kB).

### 🧭 Visor Web (`landing/view.js`)
- Sincronización del buscador con los marcadores del mapa, soporte de `dayLabel`, navegación con botón Atrás (`popstate`), idioma sincronizado con la landing, límite de 2 MB en descompresión LZ / 5 MB en archivos locales (sin saturar `#hash` en listas grandes) y safe-area móvil en la barra inferior.

## [0.9.12] - 2026-12-31

### 🌐 Web / Servidor (Docker)
- **Seguridad en ajustes (`src/lib/settings-store.ts`, `settings.ts`, `places-api.ts`)**: `getSetting` deja de exportarse como Server Action pública (ahora vive en un módulo interno solo servidor) y `google_places_api_key` se cifra en reposo con AES-256-GCM (`enc:v1:`).
- **Aislamiento multi-espacio en listas (`src/lib/actions/lists.ts`)**: `createListAction`, `togglePlaceInListAction`, `addPlacesToListAction` y `syncListPlacesAction` validan permisos y pertenencia al mismo espacio de la lista; `canReadList`/`canManageList` exigen membresía activa en grupos privados.
- **Banner móvil de instalación según plataforma (`MobileInstallBanner.tsx`, `UserHeader.tsx`)**: en navegadores móviles (oculto en escritorio, modo standalone y dentro de la app nativa Android), muestra una alerta unificada y descartable con degradado cálido y botón `×`:
  - **iOS (iPhone / iPad)**: indica cómo instalar la app como acceso directo (*Compartir → Añadir a pantalla de inicio*).
  - **Android (navegador)**: muestra el enlace directo a **Google Play** para descargar la app nativa gratuita con modo offline.
- **Carga progresiva en el registro de cambios (`DocsViewer.tsx`)**: en `/docs?tab=changelog` ahora se muestran las **8 versiones más recientes** y se cargan automáticamente las siguientes al hacer scroll (con botón de respaldo *«Cargar más versiones»*).
- **Botón *«Enlace»* simplificado y alineación en Android (`ListExportActions.tsx`, `ListsModal.tsx`)**: en **Web / Servidor** se oculta (ya existen enlaces públicos reales de servidor); en **Android Modo Local** se renombra a ***«Enlace»*** (con tooltip, ayuda `?` y confirmación clara) y el botón ***«Compartir»*** se alinea a la izquierda en lugar de quedar suelto a la derecha.
- **Botón genérico *Compartir* junto a WhatsApp (`clipboard.ts`, `ListsModal.tsx`, `PublicGuideView.tsx`, `PlaceCard.tsx`, `ComparePlacesModal.tsx`, `RandomPickerModal.tsx`, `GroupPollsModal.tsx`)**: nuevo helper `shareOrCopy()` que abre el menú nativo del sistema (Telegram, Instagram, correo, etc.) y copia al portapapeles como fallback en navegadores de escritorio.

### 📱 App Android
- **Paridad y estabilidad en Modo Local (`android-app/src/shims/actions/places.ts`, `export-import.ts`)**:
  - `createPlaceAction` ahora lee `"occasions"` (antes `"occasionIds"`), normaliza etiquetas, infiere `country`, usa `"???"` como precio por defecto y navega de vuelta al mapa (`/?focus=...`) al guardar.
  - `updatePlaceAction` ahora soporta `isClosed` (locales cerrados), permite vaciar categorías/etiquetas y actualiza `country`/`updatedAt`.
  - `parseUrlAction` deja de pasar `googleKey` como `overrideKey` para que vuelvan a funcionar la caché y el límite mensual de Google Places.
  - `resolveBulkMapLinksAction` alineado con la firma de servidor (`rawText: string` → `{ items, failedCount, totalLinks }`).
- **Prevención de crash en APK de GitHub Actions (`patch-android.mjs`)**: inyecta `com.google.android.gms.ads.APPLICATION_ID` con `process.env.ADMOB_APP_ID` o el ID oficial de test de Google como respaldo para evitar `IllegalStateException` al arrancar.
- **Anuncios desactivados también al generar el AAB/APK (`generate-runtime-config.mjs`)**: el generador de `runtime-config.js` ahora incluye `adsEnabled: false` por defecto (reactivable con `ADS_ENABLED=true`), evitando que `npm run prepare:config` volviera a activar AdMob/RevenueCat al compilar.
- **Carga progresiva en el registro de cambios offline (`LocalDocsRoute.tsx`, `DocsViewer.tsx`)**: al compartir el mismo componente `DocsViewer`, la pestaña *Cambios* en Modo Local también carga las versiones progresivamente al bajar.
- **Aviso intuitivo para listas grandes en Modo Local (`ListsModal.tsx`)**: al abrir *Compartir*, comprueba automáticamente el límite de URL (`MAX_HASH_PAYLOAD_CHARS`); si lo supera, desactiva *WhatsApp*, *Compartir* y *Enlace* y destaca el aviso con botón clicable para exportar el `.gastromap` y enlace directo al visor web.
- **Etiquetas de imagen simplificadas y mejora al cancelar *Story* (`es.json`, `en.json`, `share-card-image.ts`)**: *«Story PNG»* → *«Story»*, *«Descargar imagen (PNG)»* → *«Descargar imagen»* y evitada la descarga no deseada si el usuario cancela el menú nativo de compartir (`AbortError`).
- **Ocultado el checkbox *«Activar enlace público de solo lectura»* en Modo Local (`ListsModal.tsx`)**: solo aplica en Web / Servidor.

## [0.9.11] - 2026-12-31

### 🌐 Web / Servidor (Docker)
- **Menú de usuario (`UserHeader.tsx`)**: oculta automáticamente el acceso *«GastroMap Sin Anuncios»* cuando la app Android tiene los anuncios desactivados (`adsEnabled === false`).

### 📱 App Android
- **App 100 % gratuita y sin anuncios (`android-app/public/runtime-config.js`, `android-app/public/monetization-bridge.js`)**:
  - Añadido interruptor reversible `"adsEnabled": false` en `runtime-config.js`.
  - Cuando está desactivado, `monetization-bridge.js` omite la inicialización de AdMob, el formulario de consentimiento UMP, los banners y RevenueCat, comportándose como `isAdFree = true`.

### 🏠 Landing y Documentación
- **Limpieza de referencias a anuncios y planes de pago (`landing/index.html`, `landing/script.js`, `landing/terms.html`, `landing/privacy.html`, `PRIVACY_ES.md`, `PRIVACY.md`, `DOCUMENTACION.md`, `DOCUMENTATION.md`)**: eliminadas todas las menciones activas a AdMob, RevenueCat, suscripciones `gastromap_plus_*`, banners y planes de pago en la landing y en la documentación de privacidad.

## [0.9.10] - 2026-12-30

### 🌐 Web / Servidor (Docker)
- **Menú desplegable *Mis filtros* con resumen y buscador (`ExplorerSavedFiltersBar.tsx`, `saved-filter-criteria.ts`, `PlacesExplorer.tsx`)**:
  - Sustituida la fila de chips guardados por el botón **`Mis filtros [N] ▾`** junto a **`Filtros ▾`** en escritorio (ahorrando una fila completa), con despliegue vertical `gm-popover-in`.
  - Cada filtro guardado muestra debajo un **resumen en lenguaje natural** (`summarizeSavedFilterCriteria`, p. ej. *«Granada · €€ · #tapas · Quiero ir»*) y aparece un **buscador automático** al tener 4 o más filtros.
- **Sitios cerrados siempre al final y píldora interactiva (`explorer-filters.ts`, `PlacesExplorer.tsx`)**:
  - Al mostrar locales cerrados, ahora se ordenan siempre al final de la lista manteniendo el orden elegido para el resto.
  - Nuevo botón píldora junto al contador con icono de ojo (`visibility_off` / `visibility`): **`1 cerrado`** / **`Ocultar cerrados (1)`** (corregida interpolación `{count}`).
- **Explorador móvil y cabecera más limpios (`MobileFilterBar.tsx`, `UserHeader.tsx`, `HorizontalScroll.tsx`)**:
  - Fila 1 con buscador amplio + botón circular **`Filtros`** (`tune`) a la derecha; Fila 2 como único carrusel horizontal con **degradado dinámico a ambos lados** (`edgeFade`); Fila 3 fija sin scroll (**`Mis filtros`**, **`Cerca de mí`**, **`Decidir`** y acceso circular a **`Organizar`**).
  - Reordenado **`Quiero ir`** antes que **`Favoritos`** en escritorio y móvil.
  - Etiquetas claras **`Filtros ▾`** (barra rápida) y **`Más filtros`** (modal completo) en escritorio.
  - Selector de grupo en cabecera móvil ampliado (`flex-1 min-w-0`) para mostrar el nombre completo.
- **Unificación visual, menús y animaciones (`globals.css`, `BottomSheet.tsx`, `ThemeToggle.tsx`, `LanguageSelector.tsx`, `AdminUserMenu.tsx`, `ListsModal.tsx`, `ExplorerBanners.tsx`, `AdminDashboard.tsx`)**:
  - **Transición circular al cambiar entre modo claro y oscuro** (`startViewTransition` + `clip-path`, respetando `prefers-reduced-motion`).
  - Animación de salida suave (`gm-sheet-out` / `gm-backdrop-out`) en `DraggableSheet`, `gm-panel-reveal` en filtros rápidos y `gm-pop` reactivo en contadores/badges.
  - **Selector de idioma** como *bottom-sheet* en móvil (con buscador cuando hay más de 6 idiomas).
  - **Menú de usuario móvil** con botón `×` y etiquetas visibles **`Claro | Oscuro`** en `ThemeToggle`.
  - Eliminado el pie redundante **`Cerrar`** en *Mis listas y guías* (`ListsModal.tsx`).
  - Unificado el degradado cálido y el botón circular `×` en banners de `ExplorerBanners.tsx` y alertas de `AdminDashboard.tsx`.

### 📱 App Android
- **Compartir desde Google Maps con la app abierta (`patch-android.mjs`, `App.tsx`)**:
  - En **Modo Servidor**, `MainActivity` ahora navega directamente al host remoto permitido (`<origin>/new?url=...`) cuando llega un `ACTION_SEND` en segundo plano.
  - En **Modo Local**, añadido listener de `visibilitychange` para consumir intents pendientes al volver a primer plano.
- **Análisis de enlaces compartidos (`android-app/src/shims/actions/places.ts`)**:
  - Usa `extractFirstUrl` para enlaces precedidos de texto, soporta el orden inverso de atributos en `<meta content="..." property="og:*">` y lee `headers.location` como respaldo tras redirecciones `302`.
- **Paridad visual**: incluye todas las mejoras compartidas de *Mis filtros*, píldora de cerrados, barra móvil rediseñada, selector de idioma *bottom-sheet* y transición circular claro/oscuro.

## [0.9.9] - 2026-12-30

### 🌐 Web / Servidor (Docker)
- **Autocompletado IA con búsqueda web y ciudad al añadir sitios (`NewPlaceForm.tsx`)**: al pegar o compartir un enlace de Google Maps (especialmente enlaces con metadatos OpenGraph vacíos), `NewPlaceForm` ahora envía `city`, `groupId` (del espacio/grupo destino) y `useWebSearch` a `enrichPlaceDraftWithAiAction`, esperando además a que resuelva `getAiStatusAction()` para evitar condiciones de carrera.
- **Descripciones más completas y sin etiquetas inventadas (`src/lib/actions/ai.ts`)**:
  - Nuevo prompt de `summaryNote` (2–3 frases concretas sobre cocina, ambiente, especialidades y formato/precio) que prohíbe relleno genérico tipo *«Restaurante situado en <Ciudad>.»* o repetir solo el nombre.
  - Rango de `tags` ajustado a `0–6` con regla anti-alucinación para no asignar etiquetas genéricas (`casera`, `tradicional`, etc.) cuando no hay datos fiables.
  - `maxTokens` ampliado (`900` con búsqueda web / `480` sin ella) y límite de `summaryNote` ampliado de `320` a `480` caracteres.
- **Consulta SearXNG corregida (`src/lib/actions/ai.ts`)**: elimina el país tras la coma (`Zaragoza, España` → `Zaragoza`) y las palabras `cerrado`/`direccion` (`closed`/`address`) que contaminaban los resultados con restaurantes cerrados ajenos.

### 📱 App Android
- **Paridad en enriquecimiento IA (`android-app/src/shims/actions/ai.ts`)**: aplicadas las mismas mejoras en `summaryNote` (sin repetir el nombre ni relleno genérico), regla anti-alucinación de etiquetas (`0–6`), `maxTokens` ampliado y consulta limpia para SearXNG.

## [0.9.8] - 2026-12-30

### 🌐 Web / Servidor (Docker)
- **Scroll móvil corregido en toda la app (`BottomSheet.tsx` + 24 modales)**: corregido el bug donde modales montados con `isOpen={false}` (como `BulkCopyPlacesModal` en `/admin?tab=places`) llamaban a `useSwipeToClose(onClose)` sin `{ disabled: !isOpen }`, dejando bloqueado `overflow: hidden` en `html`/`body`. Corregido también el desbordamiento horizontal en `SearchableSelect.tsx`, `AdminDashboard.tsx` y `PlacesTableManager.tsx`.
- **Menú de usuario unificado y bottom-sheet en móvil (`AdminUserMenu.tsx`, `UserHeader.tsx`)**: ahora el menú del avatar en Superadmin y Panel de grupo sale desde abajo con `DraggableSheet` y comparte las mismas opciones principales mediante atajos `/?open=lists|groups|stats|profile`, **Explorar**, **Documentación**, **Donar con PayPal**, **Limpiar caché** y **Cerrar sesión**.
- **Botón rápido de inicio en cabecera de Superadmin y Panel de grupo (`AdminDashboard.tsx`, `GroupAdminDashboard.tsx`)**: acceso directo `home` para volver al Explorador (`/`) en 1 toque, y cierre con `Escape` en el drawer móvil de Superadmin.
- **Filtro rápido «Incompletos» en *Tabla Sitios* (`PlacesTableManager.tsx`)**: muestra con 1 clic los locales sin precio (`???`), sin descripción o sin etiquetas para auditarlos en lote con IA.
- **Endurecimiento de seguridad y backend (`places.ts`, `ai.ts`, `client.ts`, `config.ts`, `web-search.ts`, `auth.ts`)**:
  - `parseUrlAction`, `searchAddressAction` y `reverseGeocodeAction` ahora exigen sesión activa (`getCurrentUser()`) y validación de grupo/coordenadas.
  - `createPlaceAction` y `updatePlaceAction` validan protocolo `http:`/`https:` en `googleMapsUrl`, rango de coordenadas y longitudes máximas; `updatePlaceAction` opera dentro de `db.transaction()` filtrando `isNull(deletedAt)`.
  - `enrichPlaceDraftWithAiAction` filtra `tags` estrictamente por el `scopeKey` del espacio activo (evitando fugas entre grupos) y acota prompts.
  - `isValidAiBaseUrl` amplía el bloqueo SSRF (rangos link-local/CGNAT/IPv6 IMDS), los `fetch()` de IA/SearXNG deshabilitan redirecciones (`redirect: "error"`), y `searchWithSearxng` limita el tamaño de respuesta a 512 KB.
  - Eliminado el N+1 de permisos en `bulkDeletePlacesAction` (máx. 200 sitios por lote) y revocación completa de sesiones si una cuenta pasa a `disabled`.
- **Rendimiento y accesibilidad (`BulkAiAuditModal.tsx`, `PlacesTableManager.tsx`, `UserHeader.tsx`, `StatsModal.tsx`, `ListsModal.tsx`)**: `BulkAiAuditModal` añade `useSwipeToClose`, bloqueo de scroll, cierre con `Escape`/backdrop y `aria-label`; memoización de cálculos repetidos y unificación de `download-file.ts`.

### 📱 App Android
- **Paridad completa en *Gestión local* (`LocalAdminView.tsx`, `shims/actions/taxonomy.ts`)**:
  - Añadidos el filtro rápido **«Incompletos»**, botón **`Auditar IA ({n})`** en lote (`BulkAiAuditModal`), buscador de etiquetas por nombre/sinónimos y detección IA separada (**`Detectar duplicadas`** / **`Detectar sinónimos`**) con casillas por etiqueta.
  - `renameTagAction`, `deleteTagAction`, `deleteOccasionAction`, `deleteEmpty*` y `mergeTagsBatchAction` ahora actualizan realmente los sitios en SQLite local.
  - Botones táctiles más grandes (`28×28px`, iconos `16px`) en pastillas de etiquetas y ocasiones, y botones de fila más cómodos en *Sitios*.
  - **Splash nativo de GastroMap (`patch-android.mjs`)**: eliminados los `splash.png` por defecto de Capacitor y sustituidos por `drawable/splash.xml` y `values-v31/styles.xml` con el icono de GastroMap.

## [0.9.7] - 2026-12-30

### 🌐 Web / Servidor (Docker)
- **Corregidas claves de alerta en `/admin` (`AdminDashboard.tsx`)**: las alertas de secretos débiles y de contraseña por defecto `admin / admin` ahora apuntan correctamente a `admin_demo.*`.
- **Menú de usuario compartido entre Superadmin y Panel de grupo (`AdminUserMenu.tsx`, `AdminDashboard.tsx`, `GroupAdminDashboard.tsx`)**: ahora la cabecera del panel de grupo incluye el mismo desplegable de usuario con avatar, rol, acceso a Explorador, Administración (si eres superadmin), Documentación y cierre de sesión.
- **Taxonomía y herramientas IA de etiquetas mejoradas (`TaxonomyManager.tsx`, `src/lib/actions/ai.ts`)**:
  - El buscador de etiquetas en Administración ahora también encuentra por **sinónimos**.
  - Eliminado el panel de etiquetas duplicadas que aparecía por error dentro de la pestaña **Planes / Ocasiones**.
  - Separadas en **dos botones claros**: **`Detectar duplicadas`** (erratas, singular/plural, tildes) y **`Detectar sinónimos`** (equivalencias semánticas/traducciones que se guardan como sinónimos de la etiqueta destino).
  - Añadidos **checkboxes por etiqueta** dentro de cada sugerencia para elegir exactamente cuáles se unifican.
- **Auditoría IA de fichas de sitios (`ai.ts`, `parsers.ts`, `EditPlaceModal.tsx`)**:
  - `enrichPlaceDraftWithAiAction` ahora carga automáticamente los **sinónimos de todas las etiquetas** (para reutilizar la etiqueta canónica y no duplicar) y aplica la regla estricta **etiqueta vs. plato destacado** (los platos concretos van a `dishes`, nunca a `tags`).
  - Al pulsar **`Completar / Auditar con IA`** en Editar sitio se muestra una **vista previa interactiva con checkboxes** (tags a añadir/quitar, platos destacados, ocasiones, precio estimado y nota resumen) antes de aplicar cambios.
  - **Búsqueda web opcional al auditar sitios (`src/lib/ai/client.ts`, `src/lib/ai/web-search.ts`, `AiSettingsCard.tsx`, `docker-compose.yml`)**: selector en Superadmin con 3 opciones (**Desactivada**, **Gemini nativo** con `google_search` grounding sin Docker extra, o **SearXNG opcional** con perfil Docker `profiles: ["websearch"]` y botón **Probar**). Solo se ejecuta al pulsar *Completar / Auditar con IA* para verificar si el local cerró (`possibleClosed`), su precio real, carta y **ubicación verificada** (`address`, `city`, `latitude`, `longitude`, pre-marcada solo si faltan datos), mostrando las **fuentes consultadas**.
  - **Auditoría IA en lote desde *Sitios* (`BulkAiAuditModal.tsx`, `PlacesTableManager.tsx`)**: al seleccionar varios sitios con la IA activa aparece **`Auditar IA ({n})`** para analizarlos secuencialmente (máx. 25), revisar los cambios con checkboxes y aplicarlos en bloque.
  - **Protección contra falso `/setup` (`src/lib/auth.ts`)**: `countUsers()` ahora solo devuelve `0` ante tabla inexistente (`42P01`) y propaga errores de conexión/credenciales (ej. `POSTGRES_PASSWORD` incorrecta).
  - **Banner de novedades (`src/lib/whats-new.ts`)** actualizado a `0.9.7` y variables opcionales `COMPOSE_PROFILES=websearch` / `SEARXNG_SECRET` documentadas en `.env.example`.

### 📱 App Android
- **Paridad de la nueva firma `suggestTagMergesWithAiAction(tagNames, mode)`, de la auditoría IA y del selector de búsqueda web (Gemini nativo / SearXNG externo opcional)** en `android-app/src/shims/actions/ai.ts`.

## [0.9.6] - 2026-12-30

### 🌐 Web / Servidor (Docker)
- **Buscador de etiquetas en Filtros (`DecisionAssistantModal.tsx`)**: ahora busca también por **sinónimos** configurados en cada etiqueta (ej. escribir `galleta` muestra `#cookie`), y las **etiquetas y platos estrella seleccionados** aparecen siempre primero (sin quedar ocultos por el límite inicial).

### 📱 App Android
- **Paridad total** con la búsqueda por sinónimos y ordenación de seleccionados en el modal de filtros.

## [0.9.5] - 2026-12-30

### 🌐 Web / Servidor (Docker)
- **Sinónimos en etiquetas (`schema.ts`, `0026_tag_synonyms.sql`, `taxonomy.ts`, `explorer-filters.ts`, `TaxonomyManager.tsx`)**: ahora puedes configurar sinónimos en cualquier etiqueta (ej. `#cookie` → `galleta, galletas` o `#cheesecake` → `tarta de queso`) desde el botón **Sinónimos (`translate`)** en Administración / Grupo. Al buscar cualquiera de esos sinónimos en el explorador, encontrarás automáticamente los sitios con esa etiqueta. Incluye botón **`✦ Sugerir con IA`** (cuando la IA está activa) para autocompletar sinónimos, traducciones y variantes comunes.
- **Demo enriquecida (`demo-seed-data.ts`, `demo-auto-reset.ts`, `localStore.ts`)**: añadidos **sinónimos por defecto** (`cookie ↔ galleta`, `cheesecake ↔ tarta de queso`, `tapas ↔ tapeo`, etc.), sitios con **4–6 comentarios** para probar el filtro de *Comentarios mínimos*, y en Modo Local Android un 6.º sitio (*La Galleta de Oro*), una **sede extra** en *Brasa del Norte* y 2 **Apuntes rápidos («Por completar»)** (uno con `+7 días` para probar el aviso de antiguos).

### 📱 App Android
- **Paridad total de sinónimos en etiquetas (`localStore.ts`, `android-app/src/shims/actions/taxonomy.ts`, `LocalAdminView.tsx`)**: guardados directamente en SQLite local y activos al instante en el buscador del explorador.

## [0.9.4] - 2026-12-29

### 🌐 Web / Servidor (Docker)
- **Scroll en la tabla de Sitios de Superadmin (`PlacesTableManager.tsx`, `AdminDashboard.tsx`)**: añadidos `min-w-0 max-w-full`, scroll horizontal (`overflow-x-auto`) y vertical (`max-h-[70vh] overflow-y-auto`) con cabecera `sticky`, y `min-w-[880px]` para que nunca se corte ni quede bloqueada.
- **Menús móviles de «Compartir» y «Llegar» más grandes (`PlaceCard.tsx`)**: filas más cómodas al tacto en *bottom-sheet* móvil (`py-3`, `text-sm`, iconos de `22px`), manteniendo el tamaño compacto en escritorio.
- **Buscador móvil al 100 %, Acciones rápidas y botón Mapa/Lista integrado (`MobileFilterBar.tsx`, `PlacesExplorer.tsx`, `UserHeader.tsx`, `CommandPalette.tsx`)**: el buscador ocupa todo el ancho para facilitar consultas con **IA**, la cabecera elimina el icono duplicado integrando **Acciones rápidas (`bolt`)** dentro de la píldora del buscador (y abriendo una hoja limpia sin buscador en móvil), y el cambio **Mapa / Lista** queda fijado en el mismo sitio (extremo derecho) junto a los controles de vista, ordenación y paginación.
- **Añadir sedes desde Editar sitio (`EditPlaceModal.tsx`)**: el bloque *Añadir sede* ahora soporta **autocompletado directo por dirección o nombre** (`Photon + Nominatim`) y **`onPaste` automático** al pegar enlaces de Google/Apple Maps o coordenadas.
- **Menú `⋯` con acceso directo «Añadir sede» y opciones ampliadas (`PlaceCard.tsx`, `UserHeader.tsx`)**: añadida la opción **«Añadir sede»** bajo *Gestionar* (abre *Editar* directamente en el bloque de sedes), eliminada la opción duplicada *Añadir a comparar* en móvil y ampliados los menús táctiles de `⋯` y usuario (`py-3`, `text-sm`, iconos de `22px`).
- **3 nuevas integraciones IA (solo visibles cuando la IA está activa)**:
  - **Generador de itinerarios en listas (`ListsModal.tsx`)**: botón **`Organizar con IA`** (alternable entre `2d` y `3d`) que agrupa paradas por barrio/proximidad y asigna día + nota breve por comida.
  - **Detección semántica de etiquetas duplicadas (`TaxonomyManager.tsx`, `LocalAdminView.tsx`)**: botón **`Detectar similares con IA`** que sugiere fusiones (*#japo*, *#japones* → *#sushi*) y las aplica en un toque.
  - **Comparativa IA lista para WhatsApp (`ComparePlacesModal.tsx`)**: botón **`Comparar con IA`** con ganador recomendado, pros/contras, presupuesto estimado por persona y **`Copiar para WhatsApp`**.

### 📱 App Android
- **Compartir desde Google Maps más fiable (`patch-android.mjs`, `App.tsx`)**: los *intents* `ACTION_SEND` y *deep links* se retienen en nativo (`pendingShareText` / `consumePendingShare`) y se despachan también en `onPageFinished` para que el modal de añadir sitio no se pierda en arranques en frío.
- **Abrir descargas automáticamente (`patch-android.mjs`)**: al guardar archivos previsualizables (PDF, imágenes PNG/JPG o calendarios `.ics`) en Descargas, Android lanza automáticamente `Intent.ACTION_VIEW` para abrirlos.
- **Paridad total** con el buscador móvil al 100 %, menús *Compartir / Llegar* ampliados y alta rápida de sedes desde *Editar*.

## [0.9.3] - 2026-12-29

### 🌐 Web / Servidor (Docker)
- **Filtros de platos estrella (`DecisionAssistantModal.tsx`, `PlacesExplorer.tsx`)**: los distintos platos estrella y su buscador ahora solo se despliegan cuando el interruptor **«Con platos estrella»** está activado; al desactivarlo se limpia también cualquier plato seleccionado para evitar filtros ocultos.

### 🌍 Landing y Documentación
- **Landing page actualizada (`landing/index.html`, `landing/script.js`)**: incorporadas las novedades de `v0.8.8`–`v0.9.3` (autocompletado **Photon + Nominatim** sin API de Google, **IA opcional multiproveedor** con control de gasto y búsqueda en lenguaje natural, menús **«¿Dónde vamos?» / «Organizar» / «Por completar»**, filtro de **comentarios mínimos**, *bottom-sheets* con arrastre en móvil y panel **Administrar** en Android Modo Local con *Salud*, *Papelera* y *APIs e IA*).
- **Documentación y READMEs al día (`README_ES.md`, `README.md`, `DOCUMENTACION.md`, `DOCUMENTATION.md`)**: actualizados para reflejar el estado real de `v0.9.x` (eliminando etiquetas antiguas de `dev` y añadiendo las novedades de IA, buscador OSM, *¿Dónde vamos?*, *Comentarios mínimos* y Modo Local ampliado).

### 📱 App Android
- **Paridad total** en el filtro de **Platos estrella** (solo muestra la lista al activar *Con platos estrella*).
- **Banner de consejo adaptado a Modo Local (`ExplorerBanners.tsx`)**: ya no menciona *Encuestas* cuando no están disponibles (y se actualiza la referencia al menú **«¿Dónde vamos?»** en ambos modos).
- **Documentación Android al día (`android-app/README.md`)**: detalla las pestañas *Salud*, *Papelera*, *Importar / Restaurar JSON*, *APIs e IA* (Google Places New BYOK + IA en SQLite), *bottom-sheets* con arrastre y `setAllowedServerHost`.

## [0.9.2] - 2026-12-29

### 🌐 Web / Servidor (Docker)
- **Filtros mejorados (`MultiSearchableSelect.tsx`, `DecisionAssistantModal.tsx`, `PlacesExplorer.tsx`, `explorer-filters.ts`)**:
  - Las etiquetas/opciones **seleccionadas** aparecen ahora siempre al principio al volver a abrir cualquier desplegable.
  - Corregida la clave literal `common.clear` en los filtros de platos estrella y en `LocationPicker`.
  - La sección **Platos estrella** solo se muestra cuando existen sitios con platos estrella.
  - Nuevo filtro **Comentarios mínimos** (`Todas`, `1+`, `2+`, `4+`, `6+`) con chip activo en el explorador.
  - El botón **«Para ahora»** ahora actúa como interruptor (si vuelves a pulsarlo, se desactiva y limpia el filtro).
- **IA en lenguaje natural (`src/lib/ai/parsers.ts`, `src/lib/actions/ai.ts`, `PlacesExplorer.tsx`)**:
  - Detecta **`nearMe`** (*«cerca de mí»*, *«a mi alrededor»*) para activar/usar la geolocalización y ordenar por cercanía.
  - Detecta **`neighborhood`** (barrios/zonas como *«centro»*, *«albaicín»*, *«chueca»*) para filtrar dentro de la ciudad indicada.
- **Guía «Cómo funciona» renovada (`QuickGuideModal.tsx`)**: dividida en 3 pestañas (**Básico**, **Añadir sitios** e **IA (opcional)**) explicando todo lo que puedes hacer si activas la IA.
- **Scroll y menús contextuales (`BottomSheet.tsx`, `PlaceCard.tsx`, `ListsModal.tsx`)**:
  - Bloqueo de scroll del fondo (con contador para modales anidados) para que no se desplace la página de detrás.
  - Arrastre suave en el borde gris superior (`SheetHandle`) para cerrar *bottom-sheets* en móvil (con soporte `touch` y `pointer`).
  - **Nuevo envoltorio `DraggableSheet` en todos los menús/modales móviles** (`UserHeader`, `MobileFilterBar`, `QuickNotesModal`, `AiNaturalFilterModal`, `CommandPalette`, `InviteQrModal`, `PlaceCard` —*⋯*, *Compartir*, *Llegar*, *Sedes*— y `ListsModal` —`⋯` portado a `z-[1350]`—): todos abren como hojas inferiores con arrastre suave tipo persiana (`animation: none` al arrastrar) y sin autocierre por eventos `scroll`, manteniendo el popover compacto en escritorio.

### 📱 App Android
- **Paridad total** con todas las mejoras de `v0.9.2` (filtros, comentarios mínimos, guía *Cómo funciona* con IA, bloqueo de scroll, *drag-to-close* y menús contextuales como *bottom-sheet* en móvil, además de `nearMe` / `neighborhood` en `android-app/src/shims/actions/ai.ts`).

## [0.9.1] - 2026-12-29

### 📱 App Android
- **Corrección crítica al conectar con tu servidor propio (`android-app/scripts/patch-android.mjs`, `android-app/src/App.tsx`)**: añadido `setAllowedServerHost` en el puente nativo `GastroMapFiles` (guardado en `SharedPreferences`) para que el `WebView` cargue tu instancia de GastroMap dentro de la app en lugar de abrirla en Chrome.
- **Ocultado el selector «Mi Mapa Personal ⌄» en Modo Local (`UserHeader.tsx`)**: en modo sin servidor no hay grupos, así que se elimina ese desplegable innecesario de la cabecera.
- **Administrar (Modo Local) ampliado (`android-app/src/local/LocalAdminView.tsx`)**:
  - **Salud de datos y Papelera** (nueva pestaña `Salud`): detecta sitios sin coordenadas, sin categoría, sin etiqueta, sin enlace de Maps y posibles duplicados (`< 50 m` o mismo nombre), y permite restaurar o vaciar los sitios enviados a la papelera (los borrados desde *Sitios* pasan ahora primero por la papelera).
  - **Importar / Restaurar JSON** en *Datos y backup* (compatible con la copia local, sin duplicar sitios existentes).
  - **Botón Ver / Editar** en cada sitio de la pestaña *Sitios*.
  - **Google Places API (New) opcional en Modo Local (`localGooglePlaces.ts`, `android-app/src/shims/actions/places.ts`)**: nueva tarjeta en la pestaña **`APIs e IA`** para guardar tu propia clave en SQLite nativo, probarla, configurar **límite mensual local** (`900` por defecto), ver **peticiones usadas / ahorradas por caché**, consultar la guía *«¿Cómo obtener tu Google Places API Key?»* y enriquecer enlaces de Maps con nombre oficial, coordenadas exactas y rango de precio.
  - **Rediseño de «Categorías y etiquetas»**: selector visual `CustomSelect` con iconos reales de Material Symbols (evitando que `restaur…` desborde) y **Origen / Destino** apilados en líneas distintas al fusionar.

## [0.9.0] - 2026-12-29

### 🌐 Web / Servidor (Docker)
- **Eliminada la consulta automática a Overpass API (`src/lib/overpass.ts`)**: se deja de obtener y añadir horario, terraza, teléfono y web de OpenStreetMap en las notas (`NewPlaceForm.tsx`, `EditPlaceModal.tsx`), manteniendo únicamente el buscador combinado **Photon + Nominatim**.

### 📱 App Android
- **Paridad con web**: eliminada igualmente la consulta a Overpass API en el bundle local (`android-app/`).

## [0.8.9] - 2026-12-29

### 🌐 Web / Servidor (Docker)
- **Integración opcional de Inteligencia Artificial multiproveedor (`src/lib/ai/*`, `src/lib/actions/ai.ts`, `AiSettingsCard.tsx`)**:
  - Soporte para **Google Gemini**, **Claude (Anthropic)**, **OpenAI**, **Groq**, **OpenRouter** (priorizando modelos `:free`) y **Ollama** (local / compatible OpenAI), desactivada por defecto y configurable por `.env` o desde Administración.
  - Nueva tarjeta desplegable **Inteligencia Artificial** bajo *Configuración y Mapas* en `SettingsManager.tsx`: selector con estilo `CustomSelect`, guía de tier gratuito y modelos recomendados por proveedor, carga automática de modelos en vivo, prueba de conexión con latencia y claves cifradas con AES-256-GCM en `app_settings`.
  - **Control de uso y gasto estimado (`src/lib/ai/usage.ts`)**: contabiliza tokens reales de entrada/salida devueltos por cada proveedor, separa **Este mes** y **Total acumulado**, estima el gasto orientativo en USD (`$0.00` en Ollama y modelos `:free`) y permite reiniciar el contador.
- **Toggle visual `✦ IA` en el buscador principal (`PlacesExplorer.tsx`, `MobileFilterBar.tsx`)**:
  - Al activarse, cambia el buscador a modo lenguaje natural (estado índigo), evita filtrar en vivo mientras escribes y aplica filtros estructurados al pulsar **Enter** o el botón `→` (mapeando correctamente `priceLevels` `1–4` a `€`–`€€€€` y limpiando `query` cuando no hay nombre/plato concreto).
- **Autocompletar con enlace/texto potenciado con IA (`NewPlaceForm.tsx`, `TagInput.tsx`)**:
  - Conserva el texto completo pegado desde WhatsApp/Instagram/TikTok mientras `parseUrlAction` resuelve coordenadas, dirección y `googlePlaceId` exactos.
  - Nueva acción `enrichPlaceDraftWithAiAction` y botón manual **`✦ Completar con IA`** para sugerir `#etiquetas` (priorizando existentes), ocasiones, platos recomendados, estimación de precio y nota resumen cuando Google Places API no está disponible o sin cuota.
- **Integraciones adicionales en modales (`QuickNotesModal.tsx`, `AiNaturalFilterModal.tsx`, `PlaceCommentsThread.tsx`, `ExportImportModal.tsx`)**:
  - Botón **`Con IA`** en apuntes rápidos, **`Buscar con IA`** en el menú *¿Dónde vamos?*, **`Resumir con IA`** en comentarios (≥ 2 opiniones) y **`Extraer con IA`** para pegar listas libres en importación.
  - Todas las opciones de IA se ocultan automáticamente cuando la IA no está configurada.
- **Buscador de locales potenciado sin API de Google Maps ni IA (`src/lib/photon.ts`, `src/lib/osm-suggestions.ts`, `src/lib/geocoding.ts`, `LocationPicker.tsx`, `NewPlaceForm.tsx`, `EditPlaceModal.tsx`)**:
  - **Photon + Nominatim mezclados y deduplicados**: cuando Photon devuelve menos de 3 locales de hostelería, consulta también Nominatim y fusiona ambas listas sin duplicados (`< 30 m` o mismo nombre a `< 60 m`), priorizando hostelería y tu **ciudad exacta**. Incluye botón `×` de limpieza y badge de fuente (`Photon` / `OSM`).
  - **Autocompletado también en «Nombre del sitio»**: al elegir un local se rellenan de golpe **nombre** (arriba), **dirección** (abajo), ciudad, coordenadas, **enlace de Google Maps automático** (si estaba vacío), **`#etiquetas`** y **ocasiones** sugeridas gratis desde `amenity`/`cuisine` de OSM.
  - **Botón `✦ Completar con IA` en `EditPlaceModal`** (cuando la IA está activa) para sugerir etiquetas, ocasiones, precio y resumen en sitios ya guardados.
  - **Selectores `SearchableSelect`** en **Provincia** y **Municipio** (sustituyendo los `<select>` nativos, alineados en una sola fila junto a **País** en escritorio) y **sesgo geográfico desde la primera tecla** (`gastromap_last_geo_bias_v1`, también actualizado al usar el GPS).

### 📱 App Android
- **Paridad total de IA en Modo Local sin servidor (`android-app/src/shims/actions/ai.ts`, `android-app/src/local/LocalAdminView.tsx`)**:
  - Reutiliza directamente `src/lib/ai/*` (configuración, cliente HTTP, parsers y estimación de gasto) guardando la API key y los contadores de uso exclusivamente en la base de datos SQLite nativa del dispositivo (`gastromap_local.db`, tabla `local_kv`).
  - Nueva pestaña **`✦ IA`** dentro de **Administrar (Modo Local)** reutilizando `AiSettingsCard.tsx`, con carga automática de modelos, prueba de conexión y control de gasto estimado.
  - Todas las funciones de IA (toggle `✦ IA` en el buscador, `✦ Completar con IA`, apuntes rápidos, resumen de opiniones e importación libre) operativas en local con la propia clave del usuario.
- **Buscador de locales Photon + autocompletado en «Nombre del sitio» (`android-app/src/shims/actions/places.ts`)**: paridad total con web (Photon con fallback a Nominatim, sesgo geográfico, enlace de Maps automático y etiquetas/ocasiones desde OSM).

## [0.8.8] - 2026-12-29

### 🌐 Web / Servidor (Docker)
- **Nuevo menú unificado «¿Dónde vamos?» y menú «Organizar» (`WhereToGoMenu.tsx`, `ExplorerMoreMenu.tsx`, `MobileFilterBar.tsx`, `PlacesExplorer.tsx`)**:
  - **`¿Dónde vamos?`** agrupa las formas de decidir por intención (**Decido yo** → Asistente, **No quiero pensar** → Ruleta/Torneo/Plan completo, **Que decida el grupo** → Votaciones con contador y **Para ti** → ordenación por gustos).
  - **`Organizar`** (sustituye a `⋯`) agrupa **Por completar** (con contador ámbar) e **Importar / Exportar** (sin duplicar acciones).
  - En **móvil**, la fila 2 queda limpia y sin scroll recortado (`Filtros`, `Cerca`, `¿Dónde vamos?`, `Organizar`) abriendo *bottom-sheets* táctiles (con *A lista* y *Guardar filtro* dentro de *Organizar*).
- **Modales y selector de grupos desde abajo en móvil (`UserHeader.tsx`, `CommandPalette.tsx`, `InviteQrModal.tsx`)**:
  - El selector de espacios/grupos se abre ahora como *bottom-sheet* en móvil y corrige su `z-index` (`z-[1050]`) para que nunca quede debajo del botón `Deslizar lista` del mapa.
  - `CommandPalette` e `InviteQrModal` convertidos a *bottom-sheet* en móvil (`items-end`, tirador superior y `safe-area-inset-bottom`), logrando consistencia en el 100 % de modales.
- **Mejoras en «Apunte rápido / Por completar» (`QuickNotesModal.tsx`)**:
  - **Pegar varios de golpe**: modo multilínea para añadir varias recomendaciones de una vez (1 por línea, limpiando viñetas/números).
  - **Buscador interno**: filtro en tiempo real (sin tildes ni mayúsculas) cuando tienes más de 2 apuntes.
  - **Aviso y filtro de antiguos (`+7 días`)**: destaca visualmente los apuntes con 7 o más días pendientes y añade el filtro rápido `Antiguos (N)`.
- **Banner de novedades (`src/lib/whats-new.ts`)**: actualizado a `0.8.8`.

### 📱 App Android
- **Paridad total de «¿Dónde vamos?» y «Por completar»**: ambos cambios comparten la misma UI y shims locales SQLite en `android-app/`.
- **Bump de versión (`versionCode 808` / `0.8.8`)**: sincronizado automáticamente con `npm run bump -- 0.8.8`.

## [0.8.7] - 2026-12-29

### 🌐 Web / Servidor (Docker)
- **Centro de documentación interno ampliado a 8 pestañas (`src/components/docs/DocsViewer.tsx`, `src/app/docs/page.tsx`, `src/app/api/docs/[type]/route.ts`, `Dockerfile`)**: incluidos `PRIVACY*.md`, `SECURITY*.md`, `CONTRIBUTING*.md` y `SELF_HOSTING*.md` en la imagen Docker, el API y el visor interno con rejilla simétrica (4×2 escritorio / 2×4 móvil) y etiquetas españolizadas desde `i18n` (`es.json`, `en.json`, `translations.csv`).
- **Documentación y READMEs reescritos y al día (`DOCUMENTACION.md`, `DOCUMENTATION.md`, `README_ES.md`, `README.md`, `android-app/README.md`)**: actualizados a `v0.8.7` reflejando *Apunte rápido / Por completar*, registro *invite-only* por defecto, `docker-compose.yml` endurecido, alerta de secretos débiles, enlaces externos en navegador y versionado unificado.

### 🌍 Landing y Documentación
- **Centro de documentación ampliado y rediseñado (`landing/docs.html`, `landing/docs.js`, `landing/index.html`, `landing/script.js`, `landing/styles.css`)**:
  - Añadidas 4 nuevas pestañas: **Self-Hosting**, **Privacidad**, **Seguridad** y **Contribuir**.
  - Españolizadas las etiquetas en español (**README → Resumen**, **Changelog → Cambios**, **Sponsors → Apoyar**) en `docs.html`, `docs.js`, `index.html` y `script.js`.
  - Nuevo selector en rejilla simétrica tipo *segmented control* (4×2 en escritorio y 2×4 en móvil) con alturas uniformes y estado activo en degradado naranja.
  - Nueva rejilla compacta de 8 tarjetas en la sección `#docs` de la landing (4×2 escritorio / 2×4 móvil).
- **Footer compacto y común en toda la landing (`landing/index.html`, `landing/styles.css`, `landing/docs.html`, `landing/privacy.html`, `landing/terms.html`, `landing/view.html`, `landing/sponsors.html`)**: reducido de 14 a 7 enlaces esenciales (`Demo en vivo`, `Visor de listas`, `Documentación`, `Privacidad`, `Términos`, `GitHub`, `Donar ♥`) y unificado en todas las subpáginas.
- **Cabecera unificada en todas las subpáginas y centrado vertical en botones (`.btn`, `.btn-sm`)**: mismo `<header>` con logo `GastroMap`, botón **Volver a la landing** (`← Volver a la landing` en escritorio / botón circular `←` a la izquierda en móvil sin solapamientos), selector de idioma (`EN`/`ES`, sincronizado en `privacy.html` y `terms.html`), selector de tema claro/oscuro y botones `desktop-only` (`Demo en vivo ↗`, `♥ Donar`, `GitHub`).
- **Sincronización automática de versión en subpáginas (`scripts/bump-version.mjs`)**: ampliado para mantener actualizado el footer (`vX.Y.Z · Web GPL-3.0`) en las 5 subpáginas de `landing/`.

### 📱 App Android
- **Visor de documentación offline ampliado a 8 pestañas (`android-app/src/local/LocalDocsRoute.tsx`)**: añadidos `SELF_HOSTING*.md`, `PRIVACY*.md`, `SECURITY*.md` y `CONTRIBUTING*.md` en offline (`?raw`) en paridad con la web y la landing.
- **Bump de versión (`versionCode 807` / `0.8.7`)**: sincronizado automáticamente con `npm run bump -- 0.8.7`.

## [0.8.6] - 2026-12-29

### 🌐 Web / Servidor (Docker)
- **Nuevo «Apunte rápido» / bandeja «Por completar» (`quick_place_notes`, `QuickNotesModal.tsx`, `NewPlaceForm.tsx`, `PlacesExplorer.tsx`)**:
  - Pestaña *Apunte rápido* en **Añadir** para guardar recomendaciones en 2 segundos (*«La Taberna del Puerto (recomendado por Ana, probar el pulpo)»*) sin dirección, mapa ni categorías y sin contaminar el mapa, filtros ni estadísticas.
  - Píldora discreta **`Por completar (N)`** en el explorador (cuando hay apuntes pendientes) y acceso fijo en el menú `⋯` con acciones para **Completar sitio** (separa automáticamente nombre y nota completa y elimina el apunte al guardar), **Buscar en Maps**, fecha relativa (*Hoy*, *Ayer*, *Hace N días*), **Editar** o **Descartar**.
  - Migración SQL `0025_quick_place_notes.sql` y tabla `quick_place_notes` aislada por usuario/grupo.
- **Banner de novedades (`src/lib/whats-new.ts`)**: actualizado a `0.8.6`.
- **Modularización de ficheros grandes (`places.ts`, `PlacesExplorer.tsx`, `PlaceCard.tsx`, `ListsModal.tsx`, `UsersManager.tsx`, `TaxonomyManager.tsx`)**: extraídos `places/{trash,health-matches,locations,copy,duplicates,queries}.ts`, `explorer/{ExplorerBanners,ExplorerMobileMapCard,ExplorerPagination,ExplorerCompareBar,ExplorerMoreMenu,ExplorerRadiusBar,ExplorerSavedFiltersBar,ExplorerForYouBanner,ExplorerCustomPointBar,ExplorerModals}.tsx`, `place-card/{PlaceCardModals,PlaceCardDetails}.tsx`, `lists/{ListBulkPlacesTable,ListFilterEditorPanel}.tsx`, `admin/users/UsersActionModals.tsx` y `admin/taxonomy/TaxonomyActionModals.tsx` (**22 módulos enfocados**, **~3.550 líneas extraídas**; `places.ts` baja de `3.561` a `1.530` líneas, **−57 %**, y `PlacesExplorer.tsx` de `3.764` a `3.196`).
- **Hardening de Docker Compose y secretos (`docker-compose.yml`, `docker-compose.dev.yml`, `.env.example`)**:
  - `docker-compose.yml` ahora usa la imagen publicada (`alebupal/gastromap:latest`), incluye `healthcheck` de `app` (`/api/health`) y **exige** `POSTGRES_PASSWORD` y `SESSION_SECRET` (`${VAR:?error}`), sin contraseñas ni secretos de ejemplo.
  - Separado `docker-compose.dev.yml` para desarrollo local (usado por `npm run dev`).
  - Actualizado `.env.example` con dominios `example.com` y comandos `openssl rand`.
- **Registro *invite-only* por defecto y alerta en `/admin` (`settings.ts`, `admin/page.tsx`, `AdminDashboard.tsx`)**:
  - El registro público permanece **desactivado por defecto** hasta que un administrador lo active explícitamente.
  - Alerta crítica en `/admin` si en producción se detectan valores placeholder o débiles en `SESSION_SECRET` o `POSTGRES_PASSWORD` / `DATABASE_URL` (sin exponer los valores al cliente).
- **Documentación de privacidad, licencia, contribución y self-hosting**:
  - Nuevos [PRIVACY_ES.md](PRIVACY_ES.md) / [PRIVACY.md](PRIVACY.md) (tabla completa de conexiones salientes), [CONTRIBUTING_ES.md](CONTRIBUTING_ES.md) / [CONTRIBUTING.md](CONTRIBUTING.md) (con tabla de licencias por carpeta: `GPL-3.0-or-later` web/servidor vs `All rights reserved` Android), [SELF_HOSTING_ES.md](SELF_HOSTING_ES.md) / [SELF_HOSTING.md](SELF_HOSTING.md) (ejemplos de Caddy, Traefik, Nginx Proxy Manager, backups `pg_dump` y nota de rate limiting) y [SECURITY_ES.md](SECURITY_ES.md).
  - Corregida referencia obsoleta (`v0.2.x` → `0.8.x`) en [SECURITY.md](SECURITY.md).
- **CI en Pull Requests, comunidad y versionado automático**:
  - Añadidos `.github/workflows/ci.yml` (`npm run preflight` en PRs), `.github/ISSUE_TEMPLATE/` (`bug_report.yml`, `feature_request.yml`) y `.github/dependabot.yml`.
  - Ampliado `scripts/bump-version.mjs` para sincronizar también `landing/index.html` y `landing/script.js` (que mostraban versiones anteriores).

### 🌍 Landing
- **Copy y CTA del hero orientados a usuario (`landing/index.html`, `landing/script.js`)**: posicionamiento centrado en guardar, compartir sin registro y decidir en grupo; CTAs claros (*Usarla en mi móvil* / *Montarla para mi grupo* / *Ver demo sin registrarte ↗*) y etiqueta sincronizada a `v0.8.6`.

### 📱 App Android
- **Paridad de «Apunte rápido» / «Por completar»**: persistencia local SQLite (`gastromap_local_v2_quick_notes`), shim `android-app/src/shims/actions/quick-notes.ts` y apertura directa en *Apunte rápido* al compartir texto suelto (sin URL) desde WhatsApp o Notas hacia GastroMap.
- **Enlaces externos en el navegador (`android-app/scripts/patch-android.mjs`)**: al pulsar en enlaces externos (`http://` / `https://`) como GitHub, la web oficial (`gastromap.duckdns.org`), PayPal, Google Play, WhatsApp o Instagram dentro de la app, ahora se abren en Chrome / navegador externo en lugar de cargarse dentro del `WebView`. La navegación interna (`localhost` en Modo Local y el host del servidor conectado en Modo Servidor) se mantiene dentro de la app.
- **Bump de versión (`versionCode 806` / `0.8.6`)**: sincronizado automáticamente con `npm run bump -- 0.8.6`.

## [0.8.5] - 2026-12-27

### 🌐 Web / Servidor (Docker)
- **Gestión de listas más intuitiva y limpia (`ListsModal.tsx`)**:
  - **Auto-abrir al crear**: al crear una lista manual, se despliega automáticamente y abre el selector *Añadir / quitar sitios*.
  - **3 botones claros por tarjeta cerrada**: **`+ Añadir sitios`** / **`Ver / editar sitios ⌄`** (con chevron), **`Compartir ▾`** (*Copiar enlace*, *Abrir guía*, *WhatsApp*, *Story PNG* con 3 temas y *#list*) y **`⋯`** (*Filtrar en mapa*, *PDF*, *Calendario `.ics`*, *`.gastromap`*, *Offline*, *Duplicar*, *Editar nombre* y *Eliminar*).
  - **Estado vacío útil** dentro de una lista sin sitios y etiqueta **`Ruta Día X`** en las píldoras multi-parada.
- **Guía pública rediseñada (`PublicGuideView.tsx`)**: título a ancho completo, barra limpia (`Up`, *Ruta en Google Maps*, *Guardar en mi GastroMap*, `Compartir ▾` y `⋯`), *Checklist del viaje* visible solo cuando hay sitios marcados, toggle `Itinerario / Lista` y píldoras de día en una sola fila y corrección singular/plural (`1 sitio`).
- **Botón `Comentarios` siempre visible en `PlaceCard.tsx`**: permite añadir un comentario en 1 toque aunque todavía no haya ninguno (el contador solo se muestra si hay comentarios).
- **Cabecera móvil más compacta (`PlacesExplorer.tsx`, `globals.css`)**: eliminado el título *Lugares Destacados* y la barra de progreso redundante, reducida a 2 líneas limpias (`N sitios` + vistas; `Recientes ▾` + `50 / pág. ▾` con `appearance-none` y clase `gm-compact-select` a `11px`).
- **Coletilla con web al compartir (`PlaceCard.tsx`, `ListsModal.tsx`)**: añadida `cards.shared_via_gastromap` con `SITE_URL` al copiar datos del sitio, compartir nativo, WhatsApp e Instagram.
- **Banner de novedades (`src/lib/whats-new.ts`)**: actualizado a `0.8.5`.

### 📱 App Android
- **Paridad UI y versionado (`versionCode 805` / `0.8.5`)**: incluye todas las mejoras de `ListsModal.tsx`, `PlaceCard.tsx`, cabecera móvil compacta, coletilla `SITE_URL` y sincronización automática con `npm run bump -- 0.8.5`.

## [0.8.4] - 2026-12-26

### 📱 App Android
- **Corrección definitiva de teclado e insets en buscadores (`android-app/scripts/patch-android.mjs`)**: evitado el doble encogimiento del `WebView` en Android 15/16 (que dejaba un bloque blanco/oscuro y subía la barra inferior al escribir en buscadores o en usuarios del panel Admin). `contentView` ahora aplica padding únicamente para `systemBars() | displayCutout()` (`0` en `bottom` cuando el IME está visible) y reenvía los `windowInsets` con esos insets ya consumidos para que `adjustResize` gestione el teclado una sola vez.
- **Sin espacio superior duplicado en `/admin` y `/group-admin` (`AdminDashboard.tsx`, `GroupAdminDashboard.tsx`)**: eliminado el `env(safe-area-inset-top)` redundante en la cabecera y el menú lateral móvil para evitar el hueco doble bajo la barra de estado de Android.
- **Bump de versión (`versionCode 804` / `0.8.4`)**: sincronizado automáticamente mediante `npm run bump -- 0.8.4`.

## [0.8.3] - 2026-12-25

### 🌐 Web / Servidor (Docker)
- **Alineación de versión (`0.8.3`)**: igualada la versión de la web/servidor con la app Android (`package.json`, `README_ES.md`, `README.md`).
- **Interfaz más limpia en móvil y en primera visita (`PlacesExplorer.tsx`, `MobileBottomNav.tsx`, `UserHeader.tsx`, `DocsViewer.tsx`)**:
  - **Barra inferior móvil**: sustituido *Estadísticas* por **`Listas`** (`Explorar · Añadir · Listas · Menú`); *Estadísticas / Wrapped* sigue accesible desde *Menú*.
  - **Estado vacío despejado**: cuando no hay sitios guardados se ocultan el mapa vacío, el tirador de *BottomSheet*, `0 sitios`, `Pág. 1 de 1`, `Recientes` y `10 / pág.`, dejando centrado el onboarding (*Añadir mi primer sitio*).
  - **Menú de usuario en desktop y móvil (`UserHeader.tsx`)**: corregida la posición en desktop para que se abra siempre alineado bajo el avatar (`sm:left-auto` + cálculo dinámico de `top`/`right`), y compactado el menú móvil ocultando la redundancia de *Web oficial*.
  - **Documentación móvil (`DocsViewer.tsx`)**: pestañas en cuadrícula **2×2** en móvil para que los 4 títulos se lean completos y eliminado el botón *Volver* duplicado cuando hay cabecera global.
  - **Footer móvil (`page.tsx`, `App.tsx`)**: ajustado el espacio inferior sobre la barra de navegación.
- **Banner discreto de «Novedades» (`src/lib/whats-new.ts`)**: nuevo aviso descartable por versión que solo se muestra si `LATEST_RELEASE_HIGHLIGHT.version === APP_VERSION`, con enlace directo a `/docs?tab=changelog`.
- **Gorro navideño rediseñado (`GastroMapLogo.tsx`, `UserHeader.tsx`)**: mayor altura y curva natural con `h-auto` para evitar el efecto aplastado y margen superior ajustado en Navidad.

### 📱 App Android
- **Corrección de pantalla en blanco al abrir el teclado (`android-app/scripts/patch-android.mjs`)**: separados los insets de sistema (`systemBars() | displayCutout()`) y del teclado (`ime()`), aplicado `bottom = Math.max(sys.bottom, ime.bottom)` devolviendo `windowInsets` sin consumirlos y fondo transparente en el `WebView`.
- **Pantalla de conexión y nota «sin Docker» (`android-app/src/App.tsx`)**: eliminado el botón temporal *Cambiar modo o servidor* en `connecting` y añadida una nota dentro de *Conectar a mi servidor* aclarando que no hace falta Docker para el Modo Local, con enlace a la landing (`SITE_URL`).
- **Onboarding en Modo Local y menú limpio (`App.tsx`, `UserHeader.tsx`)**: unificado el estado vacío con botones *Añadir mi primer sitio* e *Importar ejemplos* (eliminado el banner antiguo duplicado), renombrado *Superadmin* a **`Gestión local`** en Modo Local y corregido el doble `pb-20` bajo el footer móvil.
- **Documentación offline funcional (`DocsViewer.tsx`, `AdminDashboard.tsx`, `GroupAdminDashboard.tsx`)**: sustituidos los últimos usos directos de `process.env.NEXT_PUBLIC_LANDING_URL` por `SITE_URL`, corrigiendo el error `process is not defined` en Vite/Android.
- **Tipado estricto en `android-app/` (`android-app/tsconfig.json`, `localStore.ts`, `shims/`)**: creado `tsconfig.json` propio, corregidos los 48 errores reales de tipos (incluyendo `LocalListRecord` en importación por deep link y `votedByMe`/`authorName` en platos locales) e integrado `tsc -p android-app/tsconfig.json --noEmit` en `npm run preflight`.
- **Bump de versión (`versionCode 803` / `0.8.3`)**: código de versión calculado automáticamente desde `package.json` (`major*10000 + minor*100 + patch` mediante `scripts/bump-version.mjs`), listo para la pista de prueba cerrada en Google Play.

## [0.8.2] - 2026-12-25

### 🌐 Web / Servidor (Docker)
- **Endurecimiento de seguridad (18 alertas CodeQL resueltas)**:
  - Nuevo helper `src/lib/safe-url.ts` (`safeExternalHref` / `safeHttpHref`) aplicado en todos los enlaces dinámicos de `LinkifiedText.tsx`, `PlaceCard.tsx` y `PlacesExplorer.tsx` para bloquear esquemas no seguros (`javascript:`, `data:`).
  - `PlacesExplorer.tsx`: saneados los IDs guardados en `gastromap_post_visit_dismissed_v1` (reconstruidos validando `/^[a-zA-Z0-9_-]{1,64}$/`) y filtrados solo campos no sensibles en la caché offline `gastromap_offline_collection_v1`.
  - `scripts/reset-admin-password.mjs`: generación sin sesgo mediante `crypto.randomInt()` y almacenamiento de contraseña temporal en archivo seguro (`0600`) en lugar de imprimirla en los logs del contenedor.
  - `landing/script.js` y `tests/engineering-quality.test.mjs`: allowlist explícita de pestañas `data-doc-link` y comprobaciones estrictas de URLs.

### 📱 App Android
- **Seguridad en shims y almacenamiento SQLite (`android-app/src/shims/actions/places.ts`, `android-app/src/local/localSqlite.ts`)**: decodificación HTML en una sola pasada (`ENTITY_MAP`) para evitar doble unescaping, eliminación del espejo redundante en `localStorage` cuando SQLite nativo está activo y allowlist explícita (`gastromap_local_v2_*`) en el fallback de navegador para no escribir nunca perfil ni credenciales.
- **Bump de versión (`versionCode 708` / `0.8.2`)**: nuevo código de versión listo para Google Play.

## [0.8.1] - 2026-12-25

### 🌐 Web / Servidor (Docker)
- **Menú de usuario por encima de todo con animación desde abajo (`UserHeader.tsx`)**: renderizado mediante `createPortal(..., document.body)` con `z-[1200]` para no quedar nunca debajo de las tarjetas ni del mapa; en móvil se abre como un **BottomSheet** deslizándose desde abajo (igual que *Wrapped*) con fondo difuminado y tirador superior.
- **URL pública global (`src/lib/site-config.ts`)**: nueva constante global `SITE_URL` / `SITE_DISPLAY_URL` (`https://gastromap.duckdns.org/` por defecto, configurable vía `NEXT_PUBLIC_LANDING_URL`) aplicada automáticamente en las imágenes compartibles de locales, planes y Stories (`share-card-image.ts`), en el texto y PNG de **Wrapped** (`StatsModal.tsx`), en `UserHeader.tsx` y en el footer web (`page.tsx`).
- **Documentación y Sponsors bilingües (`SPONSORS_ES.md`, `SPONSORS.md`, `landing/docs.js`)**: corregido el cambio a la pestaña **Sponsors** en la landing y separados los archivos de patrocinadores en español e inglés.

### 📱 App Android
- **Limpiar caché funcional en WebView (`src/lib/cache.ts`, `UserHeader.tsx`, `SettingsManager.tsx`)**: sustituido el `window.confirm()` nativo (que fallaba en Android WebView) por confirmación en dos toques dentro del botón, además de limpiar `sessionStorage` y claves temporales `gastromap_cache_*` / `gastromap_offline_list_*` (conservando todos tus sitios, listas, perfil, tema e idioma).
- **Paridad UI**: incluye el menú de usuario en BottomSheet por encima de los locales y la URL global `SITE_URL` en todas las imágenes y resúmenes generados desde la app.
- **Bump de versión (`versionCode 707` / `0.8.1`)**: nuevo código de versión listo para Google Play.

## [0.8.0] - 2026-12-25

### 🌐 Web / Servidor (Docker)
- **Interfaz menos abrumadora y más limpia (`PlacesExplorer.tsx`, `PlaceCard.tsx`, `UserHeader.tsx`, `page.tsx`)**:
  - **Menú `⋯` de acciones secundarias**: *Azar*, *Encuestas* e *Importar/Exportar* pasan al menú `⋯` para despejar la barra superior (se mantienen *Buscar*, *Cerca de mí* y *+ Añadir sitio*).
  - **Filtros con revelación progresiva**: la fila avanzada de filtros permanece plegada tras **`+ Filtros`** hasta abrirla o activar algún filtro; se elimina el borde inferior flotante en *Mis filtros* y el selector de página cuando hay ≤ 5 sitios.
  - **Tarjetas `PlaceCard` más ligeras**: muestran hasta 2 `#tags` y ocultan por defecto *plato estrella, nota pública y nota privada* tras **`Ver detalles` / `Menos detalles`** (además de *Comentarios* y *Comparar* en `⋯`).
  - **Barra de contador y alineación**: ocultado `Pág. 1 de 1` con página única, retirada la barra de progreso redundante de la cabecera de la lista, tip contextual descartable para descubrir *Azar* / *Encuestas* en `⋯`, reducido el espacio header → buscador y alineadas superior e inferiormente la lista y el mapa (`flex flex-col gap-3.5` + altura `calc(100vh-12rem+2px)`).
  - **Barra sticky opaca**: `lg:rounded-b-xl` y fondo sólido para que ninguna tarjeta asome por la esquina superior izquierda al hacer scroll.
- **Decoración navideña automática (15 dic – 7 ene) (`GastroMapLogo.tsx`, `UserHeader.tsx`, `globals.css`)**:
  - Gorrito de Papá Noel cubriendo todo el borde superior del icono, nieve cayendo y acumulándose en el logo con **sacudida cada 16 s** que la suelta, copos suaves en el header y **guirnalda SVG de bombillas** con cable ondulado y casquillos (margen inferior automático `mb-4` en Navidad y soporte `prefers-reduced-motion`).
- **Patrocinadores y documentación (`SPONSORS.md`, `Dockerfile`, `/docs`, `README*.MD`)**:
  - Nuevo archivo `SPONSORS.md` bilingüe con **`manueltomu`** como primer sponsor (sin exponer email), enlace discreto en el footer web, pestaña **Sponsors** en el Centro de Documentación (`/docs` y `/api/docs/sponsors`) y copia de `/app/SPONSORS.md` en `Dockerfile`.
  - Documentación mejorada en `README_ES.md` / `README.md` con pasos para compilar APK/AAB y guía de contribución actualizada (`npm run preflight`, i18n, paridad dual).

### 📱 App Android
- **Migración a Capacitor 8 (0 vulnerabilidades npm)**: actualizados `@capacitor/core`, `@capacitor/android`, `@capacitor/cli` a `^8`, `@capacitor/app` a `8.1.3`, `@capacitor/geolocation` a `8.2.7`, `@capacitor-community/sqlite` a `8.1.1`, `@capacitor-community/admob` a `8.5.1` y `@revenuecat/purchases-capacitor` a `15.5.1`, eliminando las alertas de Dependabot en `tar`.
- **SQLite nativo con auto-migración (`android-app/src/local/localSqlite.ts`)**: nueva capa SQLite sobre `@capacitor-community/sqlite` con caché síncrona en memoria y migración automática única desde `localStorage`, integrada en `localStore.ts`, `localProfile.ts` y `App.tsx`.
- **Deep link `gastromap://import` corregido (`App.tsx`, `patch-android.mjs`, `landing/view.js`)**: evitada la redirección prematura al servidor cuando hay deep link/share pendiente, reducido el retardo nativo a `450 ms`, diferida la alerta de importación hasta pintar la app, corregido el tamaño del logo en las pantallas de carga/selector y limpiado cualquier doble prefijo `list=`.
- **Paridad UI y documentación offline (`LocalDocsRoute.tsx`)**: incluye la pestaña offline **Sponsors** (`SPONSORS.md?raw`), las mejoras de simplificación UX y la decoración navideña compartida (sin enlazar pagos externos en la interfaz de la app).
- **Bump de versión (`versionCode 706` / `0.8.0`)**: nuevo código de versión listo para Google Play.

### 🏠 Landing / Común
- **Página pública de sponsors (`/sponsors`) (`landing/sponsors.html`, `landing/index.html`, `landing/docs.html`, `landing/docs.js`)**: nueva página dedicada con **`manueltomu`** como primer sponsor, URL limpia `/sponsors`, enlace en el footer de la landing y 4.ª pestaña *Sponsors* en el visor de documentación.

## [0.7.4] - 2026-12-25

### 🌐 Web / Servidor (Docker)
- **Decoración navideña en el header (`GastroMapLogo.tsx`, `UserHeader.tsx`)**: del 15 de diciembre al 7 de enero el icono del header muestra un gorrito de Papá Noel y destellos dorados (sin afectar al favicon ni a otras páginas).
- **Helper universal de descargas (`src/lib/download-file.ts`)**: unifica las descargas de PDF, Story PNG, Wrapped PNG, `.gastromap`, JSON, CSV, GPX, KML, GeoJSON, backup admin e ICS con compatibilidad nativa en Android WebView.

### 📱 App Android
- **Barras de estado y navegación en modo oscuro (`patch-android.mjs`)**: `setSystemBars` ahora actualiza también `contentView` y `decorView`, corrigiendo el color de ambas barras en Android 15/16 (edge-to-edge).
- **Descargas reales en `Descargas/GastroMap/` (`patch-android.mjs`, `download-file.ts`)**: nuevo puente nativo `window.GastroMapFiles.saveFile(...)` vía `MediaStore.Downloads` con notificación Toast para que imágenes, PDFs y copias se guarden correctamente desde el WebView.
- **Perfil local recordado (`localProfile.ts`, `App.tsx`)**: si ya configuraste tu perfil local una vez, al pulsar *Modo Local* entra directamente sin volver a pedir los datos (con enlace discreto *«Editar datos»*).
- **Bump de versión (`versionCode 705` / `0.7.4`)**: nuevo código de versión listo para Google Play.

## [0.7.3] - 2026-12-24

### 🌐 Web / Servidor (Docker)
- **Placeholders genéricos (`SetupAdminForm.tsx`)**: sustituido el nombre de ejemplo personal por `Ej. Test`.

### 📱 App Android
- **Placeholders genéricos (`android-app/src/App.tsx`)**: sustituidos los ejemplos personales del perfil local por `Test` y `test_fodie`.
- **Bump de versión (`versionCode 704` / `0.7.3`)**: nuevo código de versión listo para Google Play.

## [0.7.2] - 2026-12-24

### 🌐 Web / Servidor (Docker)
- **Builds Docker multi-arch nativos (`docker-image-releases.yml`)**: eliminada la emulación QEMU en favor de runners nativos en paralelo (`ubuntu-latest` + `ubuntu-24.04-arm`), con `concurrency: cancel-in-progress: true`, `timeout-minutes: 20` y unión final del manifiesto para `:vX.Y.Z` y `:latest` (~10× más rápido).

### 📱 App Android
- **Iconos nativos en compilación AAB (`build-aab.sh`, `patch-android.mjs`)**: corregido el bug por el que `build-aab.sh` no copiaba `assets/android-res` al directorio temporal de compilación y dejaba el icono por defecto de Capacitor; ahora `patch-android.mjs` usa ruta de respaldo y detiene la build si faltan los iconos.
- **Símbolos de depuración nativos (`android-app/scripts/patch-android.mjs`)**: añadido `debugSymbolLevel 'SYMBOL_TABLE'` en `defaultConfig` para eliminar la advertencia de Google Play Console sobre librerías nativas de SQLite/SQLCipher.
- **Bump de versión (`versionCode 703` / `0.7.2`)**: nuevo código de versión para subir el `.aab` limpio y con el icono correcto a Google Play.

## [0.7.1] - 2026-12-24

### 🌐 Web / Servidor (Docker)
- **Seguridad y endurecimiento del servidor**:
  - **Stored XSS en Leaflet eliminado (`MapView.tsx`, `LinkifiedText.tsx`, `map-icons.ts`)**: escape HTML completo en popups, enlaces de notas y pines/iconos `ms:`.
  - **Permisos IDOR y validación en interacciones (`interactions.ts`)**: comprobación de `getPlacePermissions()` en todas las acciones personales, rango `0–10` en valoraciones y límite de `2 000` caracteres en notas y comentarios.
  - **Endpoints y Docker (`api/health`, `api/version`, `api/admin/backup`, `rate-limit.ts`, `docker-compose.yml`, `next.config.ts`)**: `/api/health` ahora devuelve `app: "gastromap"` sin exponer versiones internas de PostgreSQL/PostGIS; `?force=true` en `/api/version` restringido a `admin`; límite de `25 MB` en copias; expiración por bucket y tope de `10 000` entradas en rate limiter; PostgreSQL vinculado a `127.0.0.1`; `HSTS` automático en producción bajo HTTPS.
  - **Base de datos y sesiones (`schema.ts`, `auth.ts`)**: nuevos índices en `sessions` (`user_id`, `expires_at`) y `sharing_group_members` (`user_id`) más limpieza periódica de sesiones expiradas.
- **PDF editorial rediseñado con soporte ES/EN (`src/lib/pdf.ts`)**: banner naranja GastroMap con enlace clicable `https://gastromap.duckdns.org/`, tarjetas con franja lateral, badge numérico, pastilla de precio, planes, `#tags`, enlace limpio a Google Maps y pie de página actualizado.
- **Categorías legibles y mapa limpio (`lists.ts`, `gastromap-format.ts`, `PublicGuideView.tsx`, `PlacesExplorer.tsx`)**: las listas exportadas desde servidor resuelven nombres legibles de categorías (`occasions`), la URL por defecto del visor es `https://gastromap.duckdns.org/view` y se ha retirado la línea que unía puntos en los mapas de guías y explorador.
- **Rendimiento y CI/CD (`MapView.tsx`, `PlaceCard.tsx`, `explorer-filters.ts`, `docker-image-releases.yml`, `scripts/security-check.mjs`)**: caché de firma `markerMetaRef` en el mapa, carga bajo demanda de `share-card-image` / `qr`, `key={place.id}`, escritura diferida en caché offline, retirada de `lucide-react` y CSS de Leaflet duplicado, `security:check` ampliado a `android-app/src/` y `landing/`, e imágenes Docker multi-arch (`linux/amd64` y `linux/arm64`) publicadas en cada tag `v*` como `:vX.Y.Z` y `:latest`.
- **Menú reorganizado y enlace Android (`UserHeader.tsx`)**: 4 bloques claros en el desplegable, restaurado **Donar con PayPal** (solo web/Docker, nunca en Google Play), y enlace «Descargar App Android» movido del banner superior al menú (visible solo en navegadores Android).
- **Landing y visor estático (`landing/index.html`, `landing/script.js`, `landing/view.html`, `landing/view.js`)**: eliminadas secciones redundantes `#preview` y `#compare`, Hero más enfocado, FAQ renovado con 7 dudas útiles, navegación a `#two-modes`/`#sharing`, visualización y búsqueda de categorías/`#tags` en `/view`, y protección anti-DoS (`500` paradas, timeout `12 s`, máximo `2 MB`).

### 📱 App Android
- **Panel «Administrar» en Modo Local (`android-app/src/local/LocalAdminView.tsx`)**: nueva vista `/admin` ligera accesible desde el menú para gestionar **Sitios** (búsqueda, detalles y borrado masivo), **Categorías y Etiquetas** (alta, borrado, fusión de categorías/etiquetas y limpiar vacías) y **Datos y Backup** (exportar JSON, cargar demo con listas de ejemplo y vaciar datos locales), ocultando lo exclusivo de servidor.
- **Perfil local editable sin contraseña (`localProfile.ts`, `EditProfileModal.tsx`, `shims/actions/users.ts`)**: permite indicar nombre, `@usuario` y correo opcional al elegir Modo Local y editarlos luego desde el menú; oculta «Cambiar contraseña» en Modo Local, usa el `locale` real y muestra la etiqueta **`Admin`** (en lugar de `Superadmin`).
- **Listas locales y deep link `gastromap://import` (`shims/actions/lists.ts`, `localStore.ts`, `App.tsx`)**: corregido el error `Cannot read properties of undefined (reading 'includes')` devolviendo siempre `placeIds` y `canManage: true`, exportación de categorías y `#tags` en listas locales, y soporte de importación directa desde el visor web con deduplicación y resumen de importación.
- **Verificación real de servidor y cambio rápido de modo (`App.tsx`, `AndroidBackToLocalBanner.tsx`, `login/page.tsx`)**: valida `/api/health` (`app: "gastromap"`) con timeout de `8 s` antes de conectar; la opción de volver a Modo Local aparece en el menú y en `/login` **únicamente** dentro del WebView de la app Android; simplificado el texto a «Conectar a mi servidor».
- **Monetización, UX y build unificado (`monetization-bridge.js`, `patch-android.mjs`, `build-aab.sh`, `android-apk.yml`)**: `hideBanner()` oculta AdMob al pasar a modo servidor; eliminado el fallback silencioso `available[0]` en compras; eliminado `key={local-rev}` para no remontar el mapa Leaflet en cada clic; ocultado «Cerrar sesión», omitido `fetch("/api/version")` y retirado el botón duplicado de Exportar copia del menú en Modo Local; alerta si `localStorage` excede cuota; footer restaurado con versión dinámica; `patch-android.mjs` compartido entre `build-aab.sh` y GitHub Actions; `android-app/www/` ignorado en Git.
- **Bundle optimizado (`LocalDocsRoute.tsx`, `vite.config.ts`, `App.tsx`)**: carga diferida (`React.lazy`) de `DocsViewer`/`.MD`, `LocalAdminView`, `NewPlaceForm` e idioma inglés (`en.json`), y `manualChunks` en Vite (bundle principal reducido de `410.9 kB` a **`210.4 kB` gzip**).

## [0.7.0] - 2026-12-24

### ✨ Visor Estático de Listas, Story PNG y Formato `.gastromap`
- **Visor web estático sin servidor (`landing/view.html`, `landing/view.js`, `src/app/view/route.ts`)**: permite abrir y explorar listas compartidas directamente en el navegador mediante enlace comprimido (`view.html#<hash>` con LZString URI-safe autónomo) o archivo JSON externo (`?src=https://...`), con mapa Leaflet sobre OpenStreetMap (sin API key), modo oscuro, dirección completa y barra inferior hacia la app.
- **Exportación de listas a PNG formato Story (`1080×1920`, 9:16)** (`src/lib/share-card-image.ts`, `ListsModal.tsx`, `PublicGuideView.tsx`): genera tarjetas verticales listas para Instagram Stories / WhatsApp 100 % en cliente con márgenes seguros, hasta 8 paradas + contador `+N`, QR opcional a `/guide/[slug]` y 3 temas (`Cálido`, `Oscuro`, `Claro`).
- **Esquema estándar `.gastromap` (`src/lib/gastromap-format.ts`)**: validación con Zod, exportación/importación compatible con `landing/view.html` y botón **Enlace sin servidor** (`view.html#hash`) en Mis listas y guías públicas, con tests en `tests/gastromap-format.test.mjs`.

### 🌐 Landing Rediseñada y Enlace Oficial de Google Play
- **Dos formas de usar GastroMap (`#two-modes`) y tabla comparativa** (`landing/index.html`, `landing/script.js`, `landing/styles.css`): Hero simplificado sin tecnicismos, tarjetas **Mapa Personal (App Android)** vs **En Grupo (Self-Hosted / Docker)**, tabla comparativa dejando claro que las **votaciones/encuestas son exclusivas de Docker**, nueva sección **Cómo funciona compartir listas** (`#sharing`) y acceso directo a `view.html` en el footer.
- **URL oficial de Google Play**: actualizados todos los botones de descarga Android a `https://play.google.com/store/apps/details?id=com.alebupal.gastromap`.
- **Retirada temporal de Railway**: eliminado `railway.toml` y retiradas las referencias activas a Railway en `next.config.ts`, landing, app Android y documentación.

### 📱 Mejoras y Correcciones en Android (`v0.7.0` / `versionCode 700`)
- **Iconos nativos reales (`android-app/assets/android-res/`)**: pre-generados los mipmaps y adaptive icons (`#ea580c`) e integrados directamente en `build-aab.sh` sin depender de ImageMagick.
- **Soporte edge-to-edge en Android 15/16 (API 36)**: añadido `WindowInsets` (`systemBars()`, `displayCutout()`, `ime()`) en `MainActivity.java` dentro de `build-aab.sh` para evitar que la cabecera se solape con el reloj y la batería.
- **Selector inicial y cambio rápido de modo (`android-app/src/App.tsx`)**: pantalla inicial más clara (`Sin cuenta · Gratis` vs `Docker · Sin anuncios`), botón rápido al servidor demo y barra compacta **«Cambiar a servidor»** siempre accesible en Modo Local.
- **Soporte Open Core en monetización (`src/lib/monetization.ts`)**: añadidas `AppEdition` (`oss` / `playStore`), `resolveAppEdition()` y bloqueo automático de anuncios en modo servidor (`isServerMode`).

### 🧹 Refactor Modular
- **Reducción de archivos grandes**: extraídos los datos estáticos de seed de `src/lib/demo-auto-reset.ts` (`3 261 → 1 996` líneas) a `src/lib/demo-seed-data.ts`, y la barra de acciones rápidas de `ListsModal.tsx` a `src/components/profile/ListExportActions.tsx`.

## [0.6.1] - 2026-12-22

### 🐛 Correcciones en Landing y Rutas Legales
- **Rutas limpias `/privacy` y `/terms`** (`src/app/privacy/route.ts`, `src/app/terms/route.ts`, `src/app/landing/[asset]/route.ts`): añadidas `privacy.html` y `terms.html` a la lista blanca `ALLOWED_ASSETS`, soporte con y sin extensión `.html`, y reescritura automática de enlaces internos.

## [0.6.0] - 2026-12-22

### 📱 App Android Dual (Modo Local Offline + Conectar a Servidor)
- **Misma interfaz completa en Android (`android-app/`)**: shell móvil con Vite + React + Capacitor que reutiliza los componentes reales de GastroMap (`PlacesExplorer`, `PlaceCard`, `MapView`, `NewPlaceForm`, `ListsModal`, `StatsModal`, `RandomPickerModal`, `DocsViewer`) funcionando 100 % offline con almacenamiento local.
- **Separación de capacidades (`app-capabilities.ts`, `app-mode.tsx`)**: en Modo Local se habilita todo el Mapa Personal (mapa Leaflet, filtros, platos «Qué pedir», listas y ruleta) y se limitan las funciones exclusivas de servidor (grupos, encuestas, actividad, explorar y administración), con opción de conectar a un servidor propio desde el menú de usuario.
- **Enlaces cortos de Google Maps sin API Key (`android-app/src/shims/actions/places.ts`)**: resolución nativa vía `CapacitorHttp` saltando `consent.google.com`, separación automática entre nombre y dirección/CP/ciudad, geocodificación directa e inversa con Nominatim (OpenStreetMap), limpieza de abreviaturas (`C.`, `C/`, `Avda.`, `Pza.`) y autodetección de ocasiones por palabras clave.
- **Navegación nativa y backups locales**: apertura directa de Google Maps (`geo:`) y Waze en Android, botón atrás nativo, visor de documentación offline (`/docs`), aviso para exportar sitios antes de cambiar a servidor, compartición directa del backup JSON mediante Web Share API y recordatorio discreto cada 5 sitios nuevos.
- **Capa de monetización opcional y licencia separada (`android-app/LICENSE`)**: integración preparada de AdMob + RevenueCat Play Billing exclusiva para la app Android (nunca en la web/Docker) y licencia propietaria para `android-app/` manteniendo el servidor bajo `GPL-3.0`.
- **Desactivación de PWA instalable en web**: retirado el manifiesto instalable en favor de la app Android nativa, con enlace directo de descarga desde navegadores Android y actualización de la landing (`landing/index.html`).

## [0.5.4] - 2026-12-17

### 🖼️ Tarjetas Open Graph para Invitaciones y Fichas Compartidas
- **Previsualizaciones ricas en WhatsApp, Telegram e iMessage** (`src/app/groups/join/[token]/opengraph-image.tsx`, `src/app/groups/join/[token]/page.tsx`, `src/app/p/[id]/og/route.tsx`, `src/app/p/[id]/page.tsx`): al compartir una invitación de grupo (`/groups/join/[token]`) o una ficha pública de restaurante (`/p/[id]`), se genera automáticamente una tarjeta `1200x630` con el nombre del grupo, anfitrión, miembros/locales o ciudad y rango de precio (protegida con firma HMAC `?s=` y sin exponer notas privadas ni comentarios).

### 📱 Atajos de PWA y Listas Offline para Viajes
- **Atajos rápidos en el icono de la app instalada** (`public/manifest.json`, `PlacesExplorer.tsx`): mantén pulsado el icono de GastroMap en Android/escritorio para abrir directamente **Añadir sitio** (`/new`), **Ruleta aleatoria** (`/?random=1`), **Encuestas activas** (`/?polls=1`) o **Mis listas**.
- **Preparar lista para viajar sin conexión** (`src/lib/offline-lists.ts`, `ListsModal.tsx`): descarga en la caché del navegador las fichas, detalles y páginas clave de cualquier lista o itinerario de viaje con barra de progreso para consultarlos en modo avión o sin cobertura.

### 📊 Ranking de Platos Estrella y Limpieza de Etiquetas
- **Top platos en Estadísticas** (`StatsModal.tsx`, `src/lib/actions/stats.ts`): nueva sección en `📊 Stats` con los platos más votados del espacio actual y sus locales asociados.
- **Fusión inteligente y por lotes de etiquetas** (`TaxonomyManager.tsx`, `src/lib/taxonomy-merge.ts`, `src/lib/actions/taxonomy.ts`): detecta grupos de etiquetas duplicadas (p. ej. `#tapas` / `#tapa` / `#Tapa`) y permite seleccionar varias para unificarlas en una sola conservando todos los locales etiquetados.

### 🧹 Simplificación PWA (Sin Web Push)
- **Eliminación de Web Push y VAPID** (`drizzle/0024_drop_web_push.sql`): retirado el sistema de notificaciones Web Push (`push_subscriptions`, `/api/push/*`, `src/lib/push.ts`, `PushNotificationCard.tsx` y la dependencia `web-push`) para simplificar la configuración y evitar incompatibilidades en PWAs instaladas.

## [0.5.3] - 2026-12-14

### 🎯 Filtros de Experiencia Combinables
- **Combinación simultánea de *Por descubrir*, *Quiero ir* y *Favoritos*** (`explorer-filters.ts`, `saved-filter-criteria.ts`, `DecisionAssistantModal.tsx`, `MobileFilterBar.tsx`, `PlacesExplorer.tsx`): ahora puedes activar *Favoritos* (`onlyFavorites`) y *Quiero ir* (`onlyPending`) al mismo tiempo que *Por descubrir* (`untried`) o *Probado por mí* (`visited_by_me`) desde escritorio, barra móvil y asistente de filtros.
- **Persistencia en URL y Filtros Guardados**: las combinaciones se sincronizan en la URL (`?exp=untried&pending=1&fav=1`) y se guardan en los filtros personalizados manteniendo retrocompatibilidad con filtros y enlaces anteriores.

## [0.5.2] - 2026-12-11

### 🍽️ «Qué pedir» (Platos estrella con votos y filtro)
- **Bloque estructurado de platos recomendados por local** (`place_dishes`, `place_dish_votes`, migración `0022_place_dishes.sql`, `PlaceDishesSection.tsx`): añade platos estrella (*Croquetas de jamón ibérico*, *Tarta de queso*...) y vota con icono `thumb_up` para recordar al instante qué pedir en futuras visitas, con deduplicación automática por nombre normalizado.
- **Píldora en tarjetas (lista y cuadrícula) y filtro dedicado**: muestra el plato más votado con sus votos en `PlaceCard` (modos lista, cuadrícula y compacto), indexa los platos en el buscador general, añade el bloque **«Qué pedir (Platos estrella)»** + toggle **«🍽️ Con platos estrella»** en `DecisionAssistantModal` (persistible en filtros guardados) y siembra platos demo en `demo-auto-reset.ts`.

### 🔔 Notificaciones Web Push nativas (PWA) con VAPID propio
- **Avisos 100 % autohospedados (0 €)** (`push_subscriptions`, migración `0023_web_push.sql`, `src/lib/push.ts`, `/api/push/*`, `public/sw.js`): generación y persistencia automática de claves VAPID en `app_settings` (o mediante `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` en `.env`) sin depender de servicios externos.
- **Alertas en tiempo real y preferencias por dispositivo**: notifica a los miembros del grupo al añadir un nuevo local o abrir una votación «¿Dónde cenamos hoy?» (limpiando suscripciones `404`/`410`), con gestión por dispositivo y prueba instantánea desde `EditProfileModal` (`PushNotificationCard.tsx`).

### 📱 Experiencia Móvil
- **Acceso rápido «Para ahora» en móvil**: añadido el chip horario **«Para ahora»** en `MobileFilterBar.tsx` igualando la barra de escritorio.

## [0.5.1] - 2026-12-11

### 🚀 Preparación para Despliegue en 1 Clic (Railway, Render, Zeabur)
- **Orígenes PaaS automáticos en `next.config.ts`**: soporte automático para `RAILWAY_PUBLIC_DOMAIN`, `RAILWAY_STATIC_URL`, `RENDER_EXTERNAL_HOSTNAME`, `RENDER_EXTERNAL_URL`, `ZEABUR_WEB_DOMAIN` y `ZEABUR_PUBLIC_DOMAIN` en `serverActions.allowedOrigins`.
- **Plantillas y guía de despliegue**: añadidos `render.yaml` (Render Blueprint con `generateValue: true` para `SESSION_SECRET` y healthcheck `/api/health`), `railway.toml` y la guía `docs/ONE_CLICK_DEPLOY.md` con la configuración completa de imagen + PostGIS.

### 🔐 Registro Mejorado e Invitación de Grupo Unificada
- **Validaciones claras e indicador de contraseña en registro**: unificada la validación en `src/lib/registration-validation.ts` (`PublicRegisterForm`, `RegisterInviteForm`, `JoinGroupClient` y `auth.ts`) mostrando requisitos en vivo (`mínimo 8 caracteres (X/8)` y coincidencia de contraseñas) y mensajes explícitos sin bloqueo silencioso del navegador.
- **Un único enlace para invitar a un grupo y registrarse**: `/groups/join/[token]` ya no redirige a `/login` a usuarios sin cuenta; permite crear cuenta y unirse directamente al grupo (creando también su Mapa Personal) mediante `registerWithGroupInviteAction`, incluso cuando el registro público está desactivado.
- **Invalidación automática tras el uso**: tanto los enlaces de registro (`/invite/[token]`) como las invitaciones de grupo (`/groups/join/[token]`, con límite por defecto de 1 uso) quedan invalidados inmediatamente después de ser utilizados.
- **Recordatorio post-visita con botón «Omitir todos»**: cuando haya varios locales visitados sin puntuación, se muestra el botón **«Omitir todos»** en `PostVisitReminderCard` para ocultarlos de una sola vez.

## [0.5.0] - 2026-12-11

### 🌐 Landing actualizada
- Cuatro nuevas tarjetas de características (Explorar con votos, filtros inteligentes y guardados, tarjetas PNG/WhatsApp, importación desde chats y valoración post-visita) en ES/EN, y `meta description` y `featureList` JSON-LD ampliados.

### ✨ Nuevas Funcionalidades Inteligentes y Compartición
- **Botón inteligente «Para ahora»** (`src/lib/smart-presets.ts`): selecciona automáticamente las ocasiones acordes a la hora del día (desayuno, tapear/aperitivo, comida, merienda, cena o copas) y oculta locales cerrados en un clic.
- **Radar «Joyas del grupo sin probar»** (`onlyGroupGems`): filtro rápido con contador que destaca los locales valorados con `8+` por otros miembros del grupo que tú aún no has visitado.
- **Tarjeta PNG descargable para WhatsApp / Stories** (`src/lib/share-card-image.ts`): nuevo botón *Descargar imagen (PNG)* en `PlaceCard` y en el ganador / *Plan completo* de `RandomPickerModal` que genera una tarjeta visual `1080×1350` lista para compartir.
- **Importador de listas y mensajes de WhatsApp / Notas** (`src/lib/whatsapp-import.ts`): el cuadro de pegado en lote de `ExportImportModal` ahora extrae también nombres de locales, ciudades (`Nombre (Ciudad)` / `Nombre - Ciudad`) y notas mezcladas con enlaces de Maps o coordenadas.

### ✨ Recordatorio Suave Post-Visita
- **Tarjeta de valoración rápida («¿Qué tal estuvo...?»)**: Al marcar un establecimiento como *Ya he ido* sin haberlo puntuado todavía (o al tener locales visitados sin nota), aparece una tarjeta discreta en la cabecera del explorador para valorarlo del `1` al `10` en un toque, añadir una nota privada rápida opcional (con soporte offline en IndexedDB) u omitir el recordatorio.

### 🛡️ Auditoría Técnica, Seguridad y Mantenibilidad
- **CI con verificación previa (`preflight`)**: Añadido job `preflight` (`npm run preflight`) obligatorio antes de construir y publicar imágenes Docker en `docker-image-branches.yml` y `docker-image-releases.yml`.
- **CSP reforzada en modo `Report-Only`**: Añadida cabecera `Content-Security-Policy-Report-Only` en `next.config.ts` cubriendo `default-src`, `script-src`, `style-src`, `font-src`, `img-src` y `connect-src`.
- **Alerta de credenciales por defecto en `/admin`**: Si la cuenta `admin` conserva la contraseña `admin` con el modo demo auto-reiniciable desactivado, el panel `/admin` muestra una alerta crítica con acceso directo a la pestaña de Usuarios.
- **Validación Zod y refactor de filtros**: Añadidos límites de tamaño y longitud con Zod en `saved-filter-criteria.ts` y `createSavedFilterAction`, y extraída la lógica pura de filtrado y ordenación de `PlacesExplorer.tsx` a `src/lib/explorer-filters.ts`.
- **Observabilidad y tipado estricto**: Añadido `src/instrumentation.ts` (`onRequestError` estructurado en JSON), eliminados los `any` en `src/lib/geocoding.ts` y `src/app/api/admin/backup/route.ts`, y añadidos tests de lógica real en `tests/explorer-and-security.test.mjs`.

## [0.4.9] - 2026-12-10

### 🐛 Correcciones en Filtros Guardados (`PlacesExplorer`)
- **Persistencia y aplicación completa de todos los filtros activos**:
  - Corregido el bug por el que los filtros guardados no almacenaban ni restauraban la selección de **Países** (`selectedCountries`), **Ciudades / Provincias** (`selectedCities`), **Pueblos / Municipios** (`selectedTowns`), **Nota mínima** (`minRating`), filtros de **«Plan con amigos»** (`selectedFriendIds`, `friendsFilterMode`, `includeMeWithFriends`, `onlyAddedByMe`, `onlyGroupUntried`), **Espacios** (`selectedSpaceFilterIds`) ni **Mostrar cerrados** (`showClosedPlaces`).
  - Añadido helper compartido `buildSavedFilterCriteria` / `normalizeSavedFilterCriteria` (`src/lib/saved-filter-criteria.ts`) con soporte retrocompatible para criterios heredados de la demo (`prices`, `occasions`, `country`, `city`), reinicio de paginación a la página 1 al aplicar un filtro y limpieza de filtros previos que no formen parte de la combinación guardada.

## [0.4.8] - 2026-12-10

### 📱 Corrección Responsive en Landing Móvil (`landing/styles.css`)
- **Eliminación total de scroll horizontal en pantallas pequeñas**:
  - Sustituidas pistas `1fr` por `minmax(0, ...)` en las cuadrículas (`.hero-grid`, `.deploy-grid`, `.demo-split`, `.cards-grid`, `.steps-grid`, `.docs-grid`, `.docs-layout`, `.live-demo-accounts`) y aplicado `min-width: 0; max-width: 100%;` en los contenedores internos (como `.deploy-copy`, `.code-window`, `.app-shell`, `.live-demo-shell` y `.demo-account-card`) para que los bloques de código y comandos Docker hagan scroll interno sin ensanchar la página.
  - Añadido `overflow-x: clip; max-width: 100%;` en `html` y `body` (conservando la cabecera fija `sticky`) y ajuste en varias líneas para `.hero-badge` y `.demo-cred-row`.

## [0.4.7] - 2026-12-10

### 📍 Detección Mejorada de Duplicados y Alta Directa como Dirección Adicional (`/new`)
- **Sugerencia en vivo con botón «Añadir como dirección adicional»**:
  - Mientras escribes el nombre, pegas un enlace de Google Maps o ajustas la ubicación en `/new`, `findPotentialDuplicatesAction` evalúa también nombres base de franquicia (`hasSameNormalizedPlaceName`), proximidad (`<= 120 m`) y todas las **sedes extra ya guardadas (`place_locations`)** del espacio destino.
  - Cada coincidencia detectada en vivo muestra ahora el contador de sedes existentes (`📍 N sedes`), el enlace directo a su ficha (`/?focus=<id>`) y el botón **«Añadir como dirección adicional»** para incorporarla sin salir del formulario ni esperar al envío final.

## [0.4.6] - 2026-12-10

### 🔒 Protección de Demo Auto-reiniciable contra Modificación por Superadmins de Prueba
- **Bloqueo inmutable por variables de entorno (`.env` / Docker)**:
  - Nuevas variables opcionales `DEMO_AUTO_RESET_ENABLED=true`, `DEMO_AUTO_RESET_LOCKED=true`, `DEMO_AUTO_RESET_INTERVAL_MINUTES=60` y `DEMO_AUTO_RESET_SCOPE=full_instance` para forzar y bloquear el auto-reinicio desde servidor sin que nadie que inicie sesión como `admin / admin` pueda desactivarlo o cambiar la frecuencia/alcance desde `/admin`. Al habilitar `DEMO_AUTO_RESET_ENABLED=true` en una base limpia, la demo se inicializa y programa sola automáticamente.
- **Protección con PIN / Clave Maestra desde la UI (`/admin > Datos Demo`)**:
  - Al activar o configurar la demo auto-reiniciable desde la web se puede definir opcionalmente un **PIN / clave maestra de bloqueo** (cifrado con **Argon2id** en `app_settings` bajo `demo_auto_reset_lock_hash`, nunca expuesto al cliente ni en backups JSON).
- **Blindaje integral de rutas críticas cuando el bloqueo está activo**:
  - Se impide en servidor desactivar o reconfigurar la demo (`configureDemoAutoResetAction`), borrar la demo (`deleteDemoPlacesAction`), resetear toda la app (`resetApplicationAction`), manipular claves `demo_auto_reset_*` vía `saveSettingAction` o sobrescribir la base de datos mediante restauración de backups (`POST /api/admin/backup`), manteniendo disponible **«Reiniciar demo ahora»**.
- **Desbloqueo de emergencia en Docker CLI**:
  - Añadida la opción `--unlock-demo` a `scripts/reset-admin-password.mjs` (`docker compose exec app node scripts/reset-admin-password.mjs --unlock-demo`) para retirar un bloqueo por PIN desde consola si el propietario lo olvida.

## [0.4.5] - 2026-12-10

### 🌟 Nueva Sección «Explorar Listas Públicas» (`/explore`), Votos «Up» e Importación
- **Directorio comunitario `/explore`**:
  - Nueva vista dedicada para descubrir todas las listas públicas compartidas en la instancia con buscador por título/ciudad/local y filtro rápido **«Solo itinerarios por días»**.
- **Votos «Up» (`place_list_votes` — migración `0021_place_list_votes.sql`)**:
  - Los usuarios autenticados pueden dar o quitar su voto **Up** tanto desde las tarjetas de `/explore` como directamente en la cabecera de cualquier guía pública (`/guide/[slug]`), con actualización optimista en tiempo real y soporte íntegro en copias de seguridad JSON.
- **Ordenación inteligente y filtros temporales**:
  - Conmutador **🔥 En tendencia** (puntuación equilibrada por frescura temporal y votos recientes), **🕒 Recientes** y **🏆 Top votadas**, combinable con ventana temporal (**Hoy**, **Esta semana**, **Este mes**, **Este año** y **Siempre**).
- **Importar lista o restaurante individual al grupo / Mapa Personal**:
  - Botón **«Importar a mi grupo»** en cada tarjeta de `/explore` (y al guardar desde `/guide/[slug]`) que copia al espacio elegido los locales que falten sin duplicarlos y crea una copia privada editable de la lista e itinerario por días.
  - Nuevo botón **«Añadir a mi mapa»** dentro de la ficha de **cada restaurante** dentro de una guía pública (`/guide/[slug]`) para importar únicamente ese establecimiento al Mapa Personal o al grupo que elijas (incluyendo sus sedes múltiples y control automático de duplicados).
- **Interruptor de visibilidad en `/admin` y datos Demo multigrupo completos**:
  - Control configurable desde `/admin > Sistema y Auditoría > General y Acceso` (*Sección Pública «Explorar Listas»*, desactivado por defecto en instancias pequeñas y activado automáticamente al sembrar la Demo).
  - Pack demo ampliado a **4 grupos completos** (`Grupo Demo Gastro`, `Ruta Gastronómica España`, `Viajeros Foodie & Brunch` y `Mesa Especial & Vinos`) con **41 establecimientos en grupo + Mapas Personales + 1 local recuperable en Papelera**, **7 guías públicas creadas por distintos usuarios y espacios** (incluida una guía desde Mapa Personal y *Ruta Fin de Semana en Madrid* 100 % madrileña) con **votos Up escalonados**, **enlaces de invitación**, **1 solicitud pendiente de aprobación** y **encuestas abiertas y cerradas**.

### 🔒 Seguridad y Dependencias
- Actualizadas mediante `overrides` en `package.json` y `package-lock.json` las dependencias transitivas `cross-spawn` (`7.0.6` -> `7.1.2`) y `minimatch` en `@typescript-eslint/typescript-estree` (`11.0.9` -> `11.0.12`), resolviendo las 3 alertas abiertas de Dependabot (`npm audit`: `0 vulnerabilities`).

### 🛠️ Recuperación de Superadmin en Docker y Mejoras de Demo
- **CLI de recuperación de contraseña de Superadmin (`scripts/reset-admin-password.mjs`)**:
  - Nuevo script ejecutable dentro del contenedor Docker (`docker compose exec app node scripts/reset-admin-password.mjs`) y vía `npm run admin:reset-password` para listar cuentas `admin`, asignar nueva contraseña (manual o `--generate`), reactivar cuentas deshabilitadas e invalidar sesiones previas con hash Argon2id.
- **Cuentas Demo `admin / admin` y `demo / demo` siempre visibles al activar Modo Demo**:
  - Al activar la demo se garantizan tanto el usuario administrador (`admin / admin`) como un usuario estándar de pruebas (`demo / demo`) dentro de `Grupo Demo Gastro`, incluyendo ahora un **entorno demo integral sin datos de Granada** para mostrar todo el potencial de la app: **27 locales en grupo** (con 4 locales multisede agrupados en `place_locations`, 1 par candidato para probar *Agrupar sedes* en *Salud de datos* y 1 local cerrado), **Mapas Personales** para `admin` y `demo`, **Ruta de Viaje por días con guía pública** (`/guide/demo-ruta-madrid`), **Autolista dinámica** y **Encuesta abierta en vivo**.
  - Al ejecutarse un reinicio completo de instancia (**Toda la instancia / sandbox público**), también se restablecen categorías (`occasions`) y etiquetas (`tags`) personalizadas, dejando la aplicación exclusivamente con los datos de demostración limpios.
  - `/login` muestra siempre el bloque informativo con las credenciales de ambos perfiles y botones de autorrelleno en 1 clic cuando el Modo Demo está activo (tanto en modo solo-demo como en sandbox completo).

### 🌐 Landing con SEO Avanzado, Demo en Vivo y Optimización de Dominios DuckDNS
- **Acceso a Demo en vivo y credenciales copiables en `landing/`**:
  - Añadido enlace y bloque destacado con la URL `https://demo.gastromap.duckdns.org/` y tarjetas copiables para Superadmin (`admin/admin`) y Usuario normal (`demo/demo`), además del enlace oficial `https://gastromap.duckdns.org/` integrado también en los pies de página de toda la aplicación web.
- **Posicionamiento SEO completo**:
  - Nuevas etiquetas `canonical`, `hreflang`, `robots`, `keywords`, tarjetas Open Graph / Twitter con imagen compatible `landing/og-image.png` (`1200×630`) y `landing/og-image.svg`, icono `landing/favicon.png` (`192×192`), datos estructurados JSON-LD (`WebSite`, `SoftwareApplication`, `FAQPage`), `landing/robots.txt`, `landing/sitemap.xml`, accesibilidad `skip-link`, botón «Subir arriba» y títulos/descripciones dinámicos al alternar ES/EN.
  - Protección `noindex, nofollow` en `layout.tsx`, `src/app/robots.ts` y cabecera `X-Robots-Tag` cuando `/landing` se solicita desde dominios distintos al de la landing, evitando indexar contenido duplicado en `demo.gastromap.duckdns.org`.
- **Optimización multi-dominio (`gastromap.duckdns.org` + `demo.gastromap.duckdns.org`)**:
  - Cabeceras CORS en `/api/docs/[type]`, `allowedOrigins` configurables para Server Actions en `next.config.ts`, `metadataBase` en `layout.tsx`, soporte binario (`og-image.png`, `favicon.png`) y reescritura automática de enlaces en `/landing/[asset]` cuando se sirve detrás de proxy raíz, y variables documentadas en `.env.example`.

### 📍 Selector de Sede al Localizar Restaurantes Agrupados en el Mapa
- Al pulsar **Mapa** en una tarjeta con múltiples direcciones agrupadas, se abre un menú emergente para elegir exactamente qué sucursal enfocar (`<placeId>` o `<placeId>::loc::<locId>`) o **«Ver todas las sedes»** (`<placeId>::all`) ajustando automáticamente el zoom para encuadrarlas todas (`src/lib/map-focus.ts`). También se incluye botón directo por sede dentro del desplegable de direcciones de cada tarjeta.

## [0.4.4] - 2026-12-10

### 🏪 Restaurantes con Múltiples Direcciones / Sedes y Agrupación Inteligente
- **Agrupación de sucursales en una sola ficha (`place_locations`)**:
  - Posibilidad de unir restaurantes de una misma marca o con el mismo nombre dentro de una única tarjeta que comparte notas públicas, comentarios, valoraciones privadas, estados (`Quiero ir` / `Ya he ido`), favoritos, planes, etiquetas, listas y votaciones.
  - Al añadir un nuevo local (`/new`), si se detecta otro establecimiento con el mismo nombre o nombre base de franquicia en el espacio destino, pregunta directamente si deseas **«Agrupar aquí»** como nueva sede o **«Guardar como local independiente»**.
  - Detección ampliada por nombre base y prefijo de marca (`extractBrandBaseName` y `hasSameNormalizedPlaceName`): reconoce sufijos entre paréntesis, separadores de sucursal y barrios/zonas (p. ej. `Mostaza Green Burger (Granada - Centro)` / `(Granada - La Zubia)`, `Los Manueles | Reyes Católicos` / `Los Manueles Monjas del Carmen`, `Bar Aliatar` / `Bar Aliatar Caleta`), evitando falsos positivos genéricos.
  - **Salud de datos mejorada (`DataHealthPanel` & `PlacesTableManager`)**:
    - Nuevo filtro **🏪 Mismo nombre**, agrupación/fusión **múltiple de varias fichas en un solo paso** (preseleccionando todo el clúster desde *Salud de datos*, desde cada fila o desde la selección por lote en *Sitios activos*) con elección de ficha principal y nombre final editable.
    - Nuevo botón persistente **Omitir** en *Salud de datos* (`place_match_dismissals`) y panel **Omitidos (N)** con **Restaurar** para descartar falsos positivos de forma compartida entre administradores.
  - **Experiencia en Tarjetas, Edición, Mapa, Filtros y Fichas Públicas**:
    - Indicador desplegable de sedes (`📍 N sedes`) en tarjetas con enlace directo a Maps y copia por dirección, más selector de sucursal dentro del menú **Cómo llegar**.
    - Panel **Direcciones / Sedes** en `EditPlaceModal` para añadir, eliminar o marcar una sucursal como sede principal.
    - Pines individuales en Leaflet para la sede principal y cada sucursal adicional (`extraLocations`) con resaltado conjunto al pasar el ratón por la tarjeta, cómputo en facetas de país/ciudad/localidad, buscador, distancia mínima y vista pública `/p/[id]`, además de respaldo completo en backups JSON (`place_locations` y `place_match_dismissals`).

### 🧪 Demo Genérica y Demo con Reinicio Automático
- **Pack Demo Genérico y cuenta estándar `admin / admin`**:
  - Renovados los datos de demostración con 24 locales genéricos (España y ciudades internacionales), 5 usuarios de prueba (`*_demo`), filtros guardados y cuenta administradora genérica `admin / admin`, eliminando cualquier referencia personal en la semilla.
- **Demo con reinicio automático (`/admin` → *Sistema y Auditoría* → *Demo*)**:
  - Nueva tarjeta para programar reinicios automáticos periódicos (`30 min`, `1 h`, `3 h`, `6 h`, `24 h`) con botón de reinicio inmediato, dos alcances seleccionables (**Solo entorno demo** conservando tus datos propios, o **Toda la instancia / sandbox público**), programador en servidor con bloqueo anti-concurrencia y aviso informativo con credenciales `admin / admin` en `/login` visible únicamente cuando el modo sandbox completo está activo.

### 🌐 Landing Estática (`/landing`) y Visor Propio de Documentación
- **Nueva landing en `landing/` servida en `/landing`**:
  - Landing page autónoma HTML5 + CSS3 + JS vanilla (incluida en Docker y build standalone) con soporte bilingüe (`ES` / `EN`), modo claro/oscuro, mini-explorador interactivo sincronizado con mapa vectorial y botón *🎲 ¿Dónde vamos hoy?*, bloque de despliegue Docker Compose copiable, FAQ interactivo y visibilidad destacada para **Donar** en barra superior, menú móvil y bloque final de apoyo.
  - **Visor de documentación independiente en `/landing/docs.html`**: permite consultar **Documentación (Docs)**, **README** y **Changelog** dentro de la propia estética y navegación de la landing (`← Volver a la landing`) sin mezclar enlaces del explorador de la app.

### 🔧 Correcciones y Mejoras de Experiencia
- **Códigos QR de invitación a grupo**: corregido el enmascarado de los bits de formato BCH/ISO (incluyendo versiones largas ≥ 7) para garantizar la lectura fiable en cámaras móviles (`src/lib/qr.ts`).
- **Invitaciones de plataforma (`/invite/[token]`)**: reparado el flujo de registro e inicio limpio de sesión (inicialización automática del Mapa Personal con planes por defecto, limpieza de sesión/suplantación previa y enlaces de invitación libres reutilizables).
- **Documentación integrada (`/docs`) desde disco**: lectura exclusiva de los ficheros `.MD` locales empaquetados en el contenedor (sin fallback externo a GitHub) y soporte directo del parámetro `?lang=es|en`.
- **Ayuda y ergonomía**: corregido el banner «Estás viendo el grupo compartido» dentro de *¿Cómo funciona?* en móvil, y habilitado el redimensionamiento vertical con el ratón (`resize-y`) en los campos de texto de *Breve descripción* y modales de notas.

## [0.4.3] - 2026-12-03

### 📱 Experiencia Móvil, Barra de Estado Dinámica y Correcciones Visuales
- **Barra de estado móvil sincronizada con el tema (`theme-color` y `color-scheme`)**:
  - Actualización dinámica de `<meta name="theme-color">` (`#faf8ff` en claro y `#0b1120` en oscuro), `color-scheme` y fondo `html` antes del primer pintado (`layout.tsx`), al alternar tema o al seguir cambios del sistema (`ThemeProvider.tsx`), junto con el ajuste de `manifest.json` a `#0b1120`.
- **Explorador y tarjetas en móvil y escritorio (`PlacesExplorer`, `PlaceCard`, `ScrollToTop`, `page.tsx`)**:
  - Corregido el recorte del botón de contraer el mapa en escritorio y el exceso de espaciado inferior.
  - Restaurado `ScrollToTop` escuchando tanto `window` como el contenedor interno del listado y colocado por encima de la barra inferior en móvil.
  - En móvil: **cuadrícula real de 2 columnas (`Grid`)** diferenciada claramente de `Lista`, **selector de elementos por página** (`5 / 10 / 20 / 50 / Todos`), **barra de progreso de exploración**, tira horizontal de **filtros guardados** (`lg:hidden`) y menús portales (`Cómo llegar`, `Compartir`, `⋮`) con margen inferior seguro y scroll interno sin cierre accidental.
- **Usabilidad táctil, mapa y navegación móvil**:
  - Prevención de auto-zoom en iOS (`font-size: 16px` en controles de formulario por debajo de `640 px`) y supresión de apertura automática del teclado virtual en selectores buscables en pantallas táctiles.
  - Corregido el botón **Menú** de `MobileBottomNav` (sin pérdida de scroll ni cierres en falso) y lupa de cabecera restringida a `/`.
  - Popups de Leaflet adaptados al tema oscuro y suprimidos en móvil cuando hay tarjeta inferior (evitando doble superposición), más restauración del bloqueo táctil del mapa al salir de pantalla completa.
  - Ajustes responsive con `safe-area-inset-bottom`, cabeceras `sticky` (`overflow-x-clip`) y cajones/barras adaptadas en formularios (`/new`, `EditPlaceModal`), modales (`PlaceCommentsThread`, `RandomPickerModal`, `GroupPollsModal`, `GroupActivityModal`, `StatsModal`), guías públicas (`/guide/[slug]`), `/docs`, `/admin` y `/group-admin`.

## [0.4.2] - 2026-12-03

### ✨ Experiencia Visual, Modos de Vista y Mapa
- **Modos de vista (`Lista` / `Grid` + `Compacta`), catálogo ancho y paginación persistente de 5 elementos**:
  - Controles combinables en el explorador para elegir **Lista** o **Grid** (hasta **3 columnas** con mapa visible en `2xl` y hasta **4 columnas** al pulsar **Ocultar mapa** en escritorio) dentro de una barra superior fija (*sticky*) con **micro-barra de progreso de exploración**, activación independiente de **Compacta** (**Grid compacto** de alta densidad), y menús separados **Cómo llegar**, **Compartir** y **`⋮`**.
  - Mejoras visuales e interactivas en tarjetas y mapa: **categorías, etiquetas `#tag` y ciudad clicables** para filtrar al instante (resaltadas cuando están activas), escala cromática progresiva por precio (esmeralda → turquesa → ámbar → violeta), borde lateral según estado (**Visitado**, **Pendiente**, **Cerrado**), avatares por categoría, badges de comentarios y nota media en modos densos, hover sincronizado tarjeta ↔ pin, **tooltips con nombre** en chinchetas, **capa de mapa oscura (`Oscuro`, sin API key)** sincronizada automáticamente con el tema claro/oscuro de la app (respetando Satélite), y pantallas de carga *Skeleton* (`loading.tsx`) en `/`, `/admin` y `/group-admin`.
  - Añadida la opción de **5 elementos por página** (`5 / pág.`) en la paginación del explorador y en todas las tablas y listados de `/admin` y `/group-admin` (incluyendo **Integrantes del grupo** con buscador rápido, **Enlaces de invitación**, **Salud de datos** y **Papelera**), recordando en `localStorage` tanto el modo de vista elegido como el tamaño de página de cada vista.

### 🛡️ Prevención y Limpieza de Duplicados
- **Detección reforzada de identidad (`src/lib/place-identity.ts`)**:
  - Ampliado `matchPlaceIdentity` para detectar coincidencias por nombre normalizado y proximidad ampliada (hasta `150 m` para nombre parcial y `500 m` para nombre exacto, resolviendo desfases habituales entre Google Maps y OpenStreetMap), por **mismo nombre y dirección normalizada** (ignorando prefijos de vía `Calle`, `C/`, `Av.`, `Plaza`, etc., sin confundir sucursales del mismo nombre en calles distintas de una misma ciudad) y por **mismo nombre exacto en la misma ciudad** (ignorando el sufijo de país, hasta `1,5 km`).
  - Nueva función `findDuplicateGroupsInSpace` para localizar pares sospechosos dentro de un mismo grupo o Mapa Personal.
- **Bloqueo preventivo en servidor con confirmación explícita (`createPlaceAction` + `NewPlaceForm`)**:
  - `createPlaceAction` verifica ahora antes de insertar si ya existe un establecimiento coincidente en el espacio destino (`googlePlaceId`, `mapsUrlKey`, nombre+distancia, nombre+dirección o nombre+ciudad) y devuelve un aviso estructurado si no se ha confirmado.
  - `NewPlaceForm` muestra la tarjeta de bloqueo con enlace al local existente y exige una confirmación explícita mediante **«Guardar de todos modos»** (`confirmDuplicate=1`) para evitar altas duplicadas accidentales.
- **Filtro «Posibles duplicados» y fusión directa en *Salud de datos***:
  - Añadido el filtro **🔀 Posibles duplicados** en `DataHealthPanel` (y su cómputo en el contador de *Salud de datos* de `/admin` y `/group-admin`) mostrando con qué locales coincide cada entrada, la marca de **Original (más antiguo)** vs **Probable duplicado** y un botón **«Fusionar»** que abre el modal de fusión con el establecimiento destino preseleccionado.

### ⚡ Caché PWA y Desarrollo
- **Invalidación automática de caché PWA y desarrollo sin caché obsoleta**:
  - Versionado dinámico de las cachés del Service Worker (`public/sw.js?v=X.Y.Z` ligado a `package.json`), cabeceras `Cache-Control: no-cache, no-store, must-revalidate` en `/sw.js` y `/manifest.json`, actualización automática al desplegar en producción, y desactivación/autolimpieza del Service Worker en desarrollo local (`next dev`) para no tener que forzar recargas sin caché.

## [0.4.1] - 2026-12-03

### 🔒 Seguridad
- **Generación criptográfica de aleatoriedad (CSPRNG, CWE-338)**:
  - Nuevo módulo [`src/lib/random.ts`](src/lib/random.ts) basado en `crypto.getRandomValues` (compatible tanto con navegador HTTP/HTTPS como con Node.js) con muestreo por rechazo (*rejection sampling*) uniforme.
  - Sustituido `Math.random()` por `crypto.getRandomValues` en el generador de UIDs para calendarios `.ics` (`src/lib/calendar.ts`), en la ruleta y emparejamiento de torneo (`RandomPickerModal`), en el planificador de rutas encadenadas (`src/lib/route-order.ts`) y en el desempate aleatorio de votaciones (`GroupPollsModal`), resolviendo las alertas de seguridad *Insecure randomness* detectadas por CodeQL.
- **Comprobación local pre-release (`npm run preflight`)**:
  - Incorporado `scripts/security-check.mjs` (`npm run security:check`) y el flujo completo `npm run preflight` (`i18n:check`, `security:check`, `tsc --noEmit`, `eslint --quiet` y `npm test`) alineado con GitHub CodeQL para prevenir alertas antes de cada release.

## [0.4.0] - 2026-12-03

### 🗳️ Votaciones en Vivo, Actividad de Grupo, Itinerarios por Días y Cierres
- **Votación en vivo «🗳️ ¿Dónde vamos hoy?» (`GroupPollsModal`)**:
  - Nueva herramienta colaborativa dentro de los grupos para crear encuestas rápidas (2 a 8 locales, voto simple o múltiple) desde el explorador (**🗳️ Votar** con contador en vivo de encuestas abiertas), desde **«🗳️ Votar estos N»** cuando filtras 2–8 locales de un grupo, desde **«🎲 Al azar»** o directamente desde el **Comparador**.
  - Resultados con actualización automática cada 10 s, insignia de ganador (`🏆`), botón **«🎲 Desempatar al azar»** cuando hay empate en cabeza, enlace directo compartible (`/?poll=<id>`) y envío formateado por **WhatsApp**, además de cierre/reapertura y borrado para el autor o administradores del grupo.
- **Feed de «🔔 Actividad reciente del grupo» (`GroupActivityModal`)**:
  - Timeline unificado accesible desde el botón de campana en la cabecera (con indicador visual de novedades no leídas) y el menú de usuario cuando hay grupos activos, con los últimos locales añadidos, comentarios y votaciones del grupo o de *Todos mis sitios*.
  - Pestañas rápidas por tipo (*Todo*, *Locales*, *Comentarios*, *Votaciones*) y salto directo al establecimiento o votación al tocar cualquier entrada.
- **Pulso del grupo y puntuación rápida en tarjetas (`PlaceCard`)**:
  - Las tarjetas de grupo muestran de un vistazo cuántos amigos quieren ir (`🕒`), cuántos lo han probado (`✅`) y la media del grupo (`★`) cuando hay 2 o más valoraciones, manteniendo privadas las notas individuales.
  - Al marcar un sitio como **✅ Ya he ido** sin nota previa, aparece un toast con acceso directo **«Puntuar»** en un toque.
- **Enviar opciones a WhatsApp desde el Comparador (`ComparePlacesModal`)**:
  - Botones directos **💬 Enviar a WhatsApp**, **📋 Copiar** y **🗳️ Crear votación** en el comparador lateral para compartir al instante las opciones finalistas (con precio, dirección y enlace a Maps) o convertirlas en encuesta del grupo.
- **Estado «⚠️ Cerrado permanentemente» + revisión en Salud de Datos**:
  - Interruptor rápido en el menú `⋮` de cada tarjeta y en *Editar establecimiento* para marcar o reabrir locales cerrados definitivamente.
  - Los locales cerrados se ocultan por defecto de las búsquedas, el mapa y *Al azar* para evitar recomendaciones obsoletas, con opción explícita **«Mostrar locales cerrados permanentemente»** en *Filtros* (`?closed=1`), además de filtro e interruptor **«Reabrir»** en `/admin` y `/group-admin > Salud de datos`.
- **«🗓️ Modo Viaje / Itinerario por días» en Guías Públicas (`/guide/[slug]`) y Clonar Guía**:
  - Editor inline por parada dentro de *Mis listas y guías* para asignar una jornada libre (con autocompletado de los días ya usados en esa guía) y una nota breve por parada.
  - Conmutador **Itinerario por días / Lista completa** en las guías públicas que agrupa las paradas por jornada, permite **filtrar el mapa y las paradas por día** con píldoras rápidas, genera un **PDF agrupado por días** con las notas de cada parada y ofrece un botón independiente **«Ruta del día»** en Google Maps cuando una jornada tiene 2 o más paradas.
  - Nuevo botón **«Guardar en mi GastroMap»** en las guías públicas para copiar sus locales a tu Mapa Personal o a cualquiera de tus grupos omitiendo duplicados.
- **Ordenación por cercanía en listas, checklist de viaje e importación múltiple de enlaces (incl. `share.google`)**:
  - Botón **«Ordenar por cercanía»** en *Mis listas y guías* (`optimizeStopsByProximity`) que ordena las paradas por proximidad geográfica (globalmente o dentro de cada jornada del itinerario).
  - **Checklist local del viaje** persistido en `localStorage` dentro de las guías públicas (`/guide/[slug]`) para ir tachando paradas sin necesidad de cuenta.
  - Resuelto completo de enlaces **`share.google/...`** en `/new` e importación masiva: detecta el nombre del local desde la redirección, lo enriquece con ubicación y genera automáticamente la URL canónica de Google Maps (`buildCanonicalGoogleMapsUrl`), junto con la nueva caja **«Pegar enlaces de Google Maps o share.google»** en *Importar* (hasta 20 enlaces en bloque).
  - Nuevo filtro **«Nuevo para todo el grupo (nadie ha ido)»** (`?untriedGroup=1`) en *Filtros* y opciones en *🎲 Al azar* para evitar sitios puntuados con nota baja (`< 5`) o elegir solo bien valorados / favoritos (`★ 8+`).
- **Simplificación de fichas (eliminación de teléfono y web)**:
  - Retirados por completo los campos `phone` y `website` de base de datos, autocompletado, importación/exportación y formularios para mantener fichas más limpias centradas en ubicación, mapas, planes y valoraciones.
- **Torneo 1 vs 1, Pasaporte + Ranking, Calendario `.ics`, Apple Maps y Rutas desde Listas**:
  - Nuevo modo **«🥊 Torneo 1 vs 1»** dentro de *🎲 Al azar* (`RandomPickerModal`) para decidir por eliminatorias rápidas entre hasta 8 candidatos filtrados.
  - Botón **«📅 Añadir al calendario (.ics)»** en el menú compartir de cada ficha, en el ganador de *🎲 Al azar* y en opciones de votación (`AddToCalendarModal` + `calendar.ts`), generando eventos estándar compatibles con Apple Calendar, Google Calendar y Outlook.
  - Enlace rápido de **WhatsApp** destacado justo tras crear una votación y soporte cross-espacio al abrir enlaces directos `/?poll=<id>` aunque estés en otro espacio.
  - Nueva pestaña **«🧭 Pasaporte»** en *Mis estadísticas* (`StatsModal` + `stats.ts`) con países y ciudades conquistadas (`probados / guardados`) y **Ranking amistoso del grupo** (mayor descubridor, más explorador, crítico más exigente, consenso del grupo y tabla comparativa).
  - Autocompletado e importación masiva compatibles ahora también con enlaces de **Apple Maps (`maps.apple.com`)** y **coordenadas pegadas (`40.4168, -3.7038`)**, convirtiéndolos automáticamente a enlace oficial de Google Maps.
  - Nuevos botones **«🗺️ Abrir ruta en Maps»** y chips por jornada dentro de *Mis listas y guías* (`ListsModal` + `buildGoogleMapsRouteUrl`).
- **Filtro por Lista en Mapa con Polyline, Plan Encadenado, ETA, Cercanos, Waze y Viaje `.ics`**:
  - Nuevo botón **«🗺️ Ver en el mapa»** en *Mis listas y guías* (y selector **«Filtrar por lista / guía»** dentro de *Filtros / Asistente*) para filtrar el explorador por cualquier lista —incluso privada— y trazar su línea de ruta (`Polyline`) en Leaflet, también activa en las Guías Públicas (`/guide/[slug]`).
  - Nuevas acciones directas en *Mis listas y guías*: **Duplicar lista**, **Descargar PDF** (disponible también en listas privadas) y **Viaje `.ics`** (`ExportTripCalendarModal` + `generateTripIcsCalendar`, también en guías públicas) para exportar todas las jornadas del viaje en un único calendario.
  - Nueva pestaña **«🌙 Plan completo»** en *🎲 Al azar* (`RandomPickerModal` + `buildChainedPlan`) que encadena 2 o 3 planes cercanos entre sí (ej. *Tapear → Comer → Copas*) con distancias, ruta en Maps y envío por WhatsApp.
  - Estimación continua de tiempo tanto a pie como en coche (`~X min 🚶 · ~Y min 🚗`) junto a la distancia en tarjetas, acción **«Ver sitios cerca de este»** (radio 1 km) en el menú `⋮`, **Abrir en Waze** + **Copiar coordenadas** en *Compartir*, y menús desplegables `⋮` y *Compartir* renderizados mediante `createPortal` para evitar recortes entre tarjetas.

## [0.3.1] - 2026-12-03

### 🗺️ Mapa Móvil
- **Popovers de Leyenda y Capas sin solapes (`MapView`)**: Elevado el `z-index` de la barra inferior de herramientas (`z-40`) y ocultado temporalmente el botón **«🔍 Buscar en esta zona»** (`z-20`) mientras está abierto el desplegable de **Leyenda (`?`)** o el selector de **Capas** en móvil.

## [0.3.0] - 2026-12-02

### ✨ Pulido Móvil, Guía Rápida y Alta desde el Mapa
- **Espaciado Móvil y Menú de Usuario (`MapView`, `PlacesExplorer`, `UserHeader`)**:
  - Elevado el `z-index` del menú desplegable de usuario y de espacios (`z-[1100]`) para que nunca queden cortados detrás del *bottom sheet* móvil (`z-[450]`).
  - Retirado el botón flotante redundante `+ Añadir sitio` (FAB) en móvil para despejar la cabecera de *Lugares Destacados* y la primera tarjeta, manteniendo el acceso fijo **Añadir** en la barra inferior (`MobileBottomNav`).
  - Reubicados los botones de la barra inferior del mapa (`bottom-7` en móvil) y **«🔍 Buscar en esta zona»** (`bottom-[4.5rem]` en móvil, `top-3` en escritorio) para evitar solapes en pantallas estrechas, y cabecera de *Lugares Destacados* en dos líneas limpias.
  - Añadido degradado indicador en el borde derecho de los carruseles de `MobileFilterBar` para mostrar que continúan horizontalmente.
- **Descubrimiento de la Guía Rápida (`?`)**: Añadido indicador visual sutil la primera vez (persistido en `localStorage`) y acceso directo **«❓ ¿Cómo funciona?»** dentro del banner de bienvenida.
- **«➕ Añadir sitio aquí» desde *Fijar punto* y URL compartible (`PlacesExplorer`, `/new`)**: Al fijar un punto en el mapa, nuevo botón directo que abre `/new?lat=...&lng=...` con confirmación visual arriba del formulario; además, el punto fijado y su radio (`pinLat`, `pinLng`, `r`) se guardan en la URL al usar *Compartir vista*, y el *bottom sheet* móvil ajusta su margen para no tapar la barra de *Punto en mapa*.
- **«🎲 Al azar» sin repeticiones (`RandomPickerModal`)**: Al pulsar *Probar otro*, evita repetir los locales ya mostrados en la sesión hasta agotar candidatos.
- **Atajos de Campo y Seguridad al Borrar (`LocationPicker`, `PlaceCard`, `DecisionAssistantModal`)**:
  - Botón **«📍 Usar mi ubicación»** en `/new` para capturar coordenadas GPS al instante si estás en el propio local.
  - Toast con botón **«Deshacer»** al eliminar un sitio desde la tarjeta (restauración inmediata desde la Papelera).
  - Filtro rápido **«Solo mis aportaciones»** dentro de *Filtros* (sincronizado en URL con `?mine=1`).
  - Insignia discreta **«Nuevo»** en tarjetas añadidas hace menos de 7 días, botón **«Vista compacta»** en el listado y opción **«Abrir en Apple Maps»** en el menú compartir de cada tarjeta.
  - Botón **«GastroMap»** visible en móvil en Guías Públicas (`/guide/[slug]`), aviso `beforeunload` si sales de `/new` con datos sin guardar y conteos SQL `COUNT(*)` optimizados en `stats.ts`.
  - Código **QR de invitación** local en `GroupsModal` y `/group-admin`, botón **QR** y descarga en **PDF** desde Guías Públicas (`/guide/[slug]`), píldora rápida **«Limpiar (N)»** en el *bottom sheet* móvil y atajo **`/`** en escritorio para enfocar el buscador.
- **Correcciones de Bugs, UX y Seguridad (`PlacesExplorer`, `/group-admin`, `/admin`, `sw.js`, `stats.ts`)**:
  - Corregida la ordenación por distancia al usar *Fijar punto* (`customMapPoint`) sin GPS, y estabilizada la paginación al marcar favoritos o estados personales en páginas 2+.
  - Corregido el reinicio silencioso de `requireJoinApproval` y la sincronización de la tabla de sitios al cambiar de grupo en `/group-admin`.
  - Importación desde `/group-admin` vinculada explícitamente al grupo activo, con transacciones por sitio y aviso cuando un lote supera los 300 locales.
  - Unificado el modal **«Mi nota»** (`PlacePersonalNotesModal`) para editar tanto puntuación como nota privada de texto, eliminado el sesgo por defecto a Granada en `LocationPicker`, añadido contador en la pestaña *Por descubrir*, icono `menu` en `MobileBottomNav`, i18n completo en `/p/[id]` y respaldo `copyText` en portapapeles HTTP/LAN.
  - Excluidas las rutas `/api/*` y `?_rsc=` de la caché del Service Worker (`public/sw.js`), corregida la resolución por `scopeKey` de categorías en `stats.ts` y agregada taxonomía de todos los grupos en `/admin`.

## [0.2.9] - 2026-11-30

### 👋 Claridad de Grupos, Mapa y Guías Públicas
- **Explicación Clara de Grupos vs Mapa Personal**: Añadidos textos contextuales en el formulario de alta (`/new`) indicando si el sitio será compartido con el grupo o privado, aviso informativo en el selector de espacio de la cabecera y **banner de bienvenida descartable** en el explorador para nuevos usuarios.
- **Invitación de Grupo Enriquecida (`/groups/join/[token]`)**: Muestra el icono, la descripción del grupo, el recuento de miembros/sitios y la explicación de funcionamiento antes de unirse.
- **Botón «🔍 Buscar en esta zona» en el Mapa**: Al mover o hacer zoom en el mapa, aparece una píldora flotante para filtrar los resultados al encuadre visible (con botón rápido para quitar el filtro de zona).
- **Herramientas Avanzadas del Mapa (`MapView`)**: Añadidos selector de capa (**Callejero** y **Satélite** *Esri*), **«Fijar punto»** en cualquier lugar del mapa para ordenar/filtrar por radio (`500 m` a `5 km`) sin depender del GPS, botones rápidos **«Encajar todos»** / **«Mi ubicación»**, **mini-leyenda** de colores y modo **Pantalla completa**.
- **Guía Pública a Ancho Completo y Acceso a Edición (`/guide/[slug]`)**: Igualado el ancho de la vista de guía pública al resto de la aplicación (`max-w-[1720px]`) y añadido el botón **«Editar lista»** (`/?openLists=1`) cuando el autor o un administrador la visita con sesión iniciada.
- **Ayuda Contextual y Guía Rápida «❓ ¿Cómo funciona?»**: Añadido botón `?` en la cabecera (y en el menú móvil) que abre un resumen visual en 4 tarjetas (*Espacios*, *Decidir dónde ir*, *Herramientas del mapa* y *Listas / Guías*), tooltips interactivos (`<HelpTip />`) junto a *«✨ Para ti»*, *«Plan con amigos»* y *Mis listas*, distinción clara en tooltips entre *Mi nota* (privada) y *Comentarios* (del grupo), estado vacío guiado cuando un espacio no tiene sitios y truco para compartir desde Google Maps en `/new`.
- **Correcciones de Scroll, Mapa y Limpieza UI**: Corregido el estado en blanco al usar *Fijar punto* en el mapa (`className` estático en `MapView` + `boundsKey` estable), habilitado el scroll con rueda del ratón en ventanas estrechas (`overflow-x-clip` y `scrollWheelZoom` sincronizado) y arrastre con ratón en los carruseles de `MobileFilterBar`, migrado el script inicial de tema/SW en `layout.tsx` a `next/script` (`beforeInteractive`) y eliminado código muerto del antiguo panel de filtros inline.

## [0.2.8] - 2026-11-28

### 🔖 Autolistas Dinámicas y Tabla de Administración de Listas
- **Listas Autoalimentadas por Filtros (`isAuto` + `filterCriteria`)**: Al crear una lista desde el filtro del explorador («A lista») o desde *Mis listas y guías*, puedes activarla como **Autoalimentada** (p. ej. *Tenerife + Tapas + #comida canaria*). Cualquier sitio nuevo o editado que cumpla esas reglas entra automáticamente en la lista y en su guía pública (`/guide/[slug]`), pudiendo pasarla a manual en cualquier momento conservando sus paradas.
- **Editor de Filtros de Autolista (`ListsModal`)**: Permite editar en vivo ciudad, país, categorías, etiquetas, precios y texto con vista previa del recuento de coincidencias.
- **Interfaz Tipo Tabla para Administrar Sitios (`ListsModal`)**: Tabla con buscador, filtros por ciudad/categoría/estado (*Todos / En la lista / Fuera*), botones *Marcar/Desmarcar visibles* y guardado conjunto (`syncListPlacesAction`) para añadir y quitar varios locales a la vez.

## [0.2.7] - 2026-11-27

### 📱 Móvil y Listas
- **«Guardar» y «A lista» en Móvil (`MobileFilterBar` y `PlacesExplorer`)**: Añadidos los accesos rápidos *A lista* y *Guardar* filtro directamente en la barra móvil (y en el pie de *Filtros*), junto al mini-formulario móvil para guardar combinaciones al instante.
- **Icono de Compartir Lista (`ListsModal`)**: Sustituido el icono `chat` (bocadillo de comentario) por `share` en el botón de compartir guía por WhatsApp.

## [0.2.6] - 2026-11-27

### 🔖 Listas y Guías en Lote
- **Añadir Vista Filtrada a una Lista (`PlacesExplorer` → `BulkAddToListModal`)**: Nuevo botón **«A lista»** junto a *Compartir vista* / *Guardar* (y en el panel móvil `+ Filtros`) para añadir de golpe todos los sitios filtrados (p. ej. una ciudad de viaje como *Tenerife*) a una lista existente o crear una guía pública nueva al vuelo con enlace copiable al instante.
- **Añadir Varios Sitios dentro de `Mis listas` (`ListsModal`)**: Al desplegar cualquier lista, nuevo botón **«Añadir varios sitios»** con buscador, filtro por ciudad, botón *Seleccionar visibles* y checkboxes para incorporar múltiples locales de una vez omitiendo duplicados (`addPlacesToListAction`).

## [0.2.5] - 2026-11-27

### 🛡️ Moderación de Autoría
- **Elegir Autor al Añadir un Sitio (`/new`)**: Superadministradores y administradores del grupo destino pueden seleccionar el autor (incluyendo `👻 @usuario_eliminado`) directamente al crear un nuevo establecimiento, con validación de permisos en servidor (`createPlaceAction`).

## [0.2.4] - 2026-11-27

### 🔒 Seguridad
- **Lista Blanca Estática de Orígenes en Resolución de Google Maps (`src/lib/maps.ts`)**: Reemplazada la reconstrucción dinámica de origen por un diccionario cerrado de orígenes constantes (`ALLOWED_GOOGLE_ORIGINS`) para eliminar cualquier vector SSRF y cerrar la alerta CodeQL `js/request-forgery`.

## [0.2.3] - 2026-11-27

Actualización de endurecimiento de seguridad (CodeQL y Dependabot a 0 alertas).

### 🔒 Seguridad y CI
- **Validación Anti-SSRF Reforzada (`src/lib/maps.ts`)**: Expresiones regulares ancladas para dominios oficiales de Google Maps/Consent y reconstrucción explícita de la URL validada antes de `fetch`.
- **Decodificación HTML en Una Sola Pasada (`src/lib/maps.ts`)**: `decodeHtmlEntities` resuelve entidades en un único paso evitando el doble desescapado.
- **Validación Exacta de Hosts de Teselas (`public/sw.js`)**: Comprobación estricta por igualdad o subdominio (`.endsWith`) para `tile.openstreetmap.org` y `basemaps.cartocdn.com`.
- **Parser XML Seguro para KML/GPX (`ExportImportModal.tsx`)**: Sustitución de `DOMParser` por un extractor XML ligero sin interpretación HTML.
- **Permisos Mínimos en GitHub Actions**: Añadido `permissions: contents: read` en los workflows de Docker (`docker-image-branches.yml` y `docker-image-releases.yml`).
- **Dependencias a 0 Vulnerabilidades**: Añadido `overrides` para `esbuild >= 0.25.0` en `package.json`, eliminando la alerta transitiva de `drizzle-kit` (`npm audit`: 0 vulnerabilidades).

## [0.2.2] - 2026-11-27

Nuevas funciones de descubrimiento, importación y compartición pública, mejoras en la administración de grupos y actualización completa del stack a **Next.js 16 + Node.js 22**.

### ✨ Novedades
- **Ordenación «✨ Para ti (Tus gustos)»**: Nueva opción en *Ordenar por* que puntúa cada sitio según tus categorías, etiquetas, rangos de precio y ciudades favoritas o mejor valoradas, priorizando sitios afines por descubrir y mostrando un banner resumen con las preferencias detectadas.
- **Ficha Pública Compartible (`/p/[id]`) con Open Graph**: Nueva opción *Enlace de ficha pública* en el menú Compartir de cada tarjeta que genera un enlace firmado con HMAC (`/p/[id]?s=<token>`) y vista previa enriquecida para WhatsApp/Telegram (Open Graph / Twitter Card) sin exponer notas privadas, comentarios de grupo ni miembros.
- **Importación CSV de Google Takeout y Deduplicación Automática**: El importador CSV limpia BOM UTF-8, reconoce cabeceras en español/inglés con tildes (`Título`, `Nota`, `Note`, `Comentario`, `URL`, `Etiquetas`) y omite automáticamente duplicados en el espacio destino por enlace de Google Maps o nombre normalizado.
- **Copiar Dirección en un Toque**: Nuevo botón rápido junto a la dirección en cada tarjeta (`PlaceCard`) para copiarla al portapapeles al instante.

### 🛡️ Grupos, Móvil y Seguridad
- **Ceder Propiedad y Salir del Grupo (`/group-admin > Ajustes`)**: El creador del grupo puede transferir la propiedad a otro miembro activo existente y abandonar el grupo sin eliminar su catálogo, con opción de pasar sus propios sitios y comentarios a **`👻 @usuario_eliminado`**.
- **Distintivo Visual para `👻 @usuario_eliminado`**: Tarjetas (`PlaceCard`), comentarios (`PlaceCommentsThread`) y tablas de administración (`PlacesTableManager`) muestran con icono `👻` y estilo atenuado las aportaciones reasignadas a la cuenta fantasma.
- **Menús Móviles sin Scroll Lateral (`/admin` y `/group-admin`)**: Ajustadas las cabeceras de ambos drawers y `overflow-x-hidden` para evitar desbordamiento horizontal en pantallas estrechas.
- **Tests Anti-SSRF**: Añadida verificación automática en `tests/` para la validación de dominios, bloqueo de IPs privadas y redirecciones manuales en enlaces de Google Maps.

### ⚙️ Plataforma y Dependencias
- **Actualización de Dependencias y Entorno**: Actualizados `Node.js 22` (`Dockerfile`), `next` (`16.4.6` con Turbopack), `eslint` (`9.x`), `drizzle-orm` (`0.45.4`), `drizzle-kit` (`0.31.11`) y `zod` (`4.6.7`), eliminando todas las vulnerabilidades altas (`0` en producción).
- **Build Turbopack Limpio**: Añadido `turbopackIgnore` en `/api/docs/[type]` y exclusión de `/api` en Tailwind para evitar trazados dinámicos innecesarios en Next.js 16.

## [0.2.1] - 2026-11-26

Actualización de endurecimiento de seguridad y moderación avanzada de autoría sobre `v0.2.0`.

### 🔒 Seguridad
- **Protección Anti-SSRF en Enlaces de Google Maps**: Validación estricta de `hostname` oficial y bloqueo de IPs privadas/locales (`127.x`, `10.x`, `172.16-31.x`, `192.168.x`, `169.254.x`, `::1`, `.local`, `.internal`) tanto en la URL inicial como en cada salto de redirección manual (`redirect: "manual"`, máx. 4 saltos).
- **Cookies `Secure` Automáticas tras HTTPS**: Las cookies `HttpOnly` de sesión e impersonación activan `secure: true` automáticamente cuando la petición llega por HTTPS detrás de un proxy inverso (`x-forwarded-proto: https` o `COOKIE_SECURE=true`), manteniendo compatibilidad con `http://localhost`.
- **CSP Endurecida y Respuestas Limpias**: Añadido `object-src 'none'` en `Content-Security-Policy` y mensajes genéricos sin detalles internos en errores de `/api/docs/[type]`.
- **Control de Secreto de Cifrado en Producción**: Validación y aviso de `APP_SECRET` / `SESSION_SECRET` para el cifrado `AES-256-GCM` de claves de Google Places API.

### 🛡️ Moderación de Autoría y Cuenta Fantasma
- **Conservar Aportaciones bajo Cuenta Fantasma (`👻 @usuario_eliminado`)**: Al eliminar una cuenta en `/admin > Usuarios`, el superadministrador puede conservar todos sus sitios y comentarios de grupo asignados a la cuenta de sistema protegida `@usuario_eliminado` (deshabilitada y sin acceso), además de las opciones de reasignar al creador de cada grupo o purgar.
- **Reasignación de Autor al Editar Sitios y Comentarios**: Superadministradores y administradores de grupo pueden cambiar el autor (`SearchableSelect` alfabético, incluyendo `@usuario_eliminado`) directamente desde el modal de edición de un sitio (`EditPlaceModal`) y desde la edición de cualquier comentario (`PlaceCommentsThread`).

## [0.2.0] - 2026-11-26

Evolución multi-espacio de **GastroMap**: registro público configurable, **Mapa Personal privado** para cada cuenta y **grupos de amigos 100 % aislados** donde cada grupo funciona como su propia app independiente con sus sitios, categorías, etiquetas, listas y administradores propios.

### 🌍 Espacios Independientes, Grupos de Amigos y Mapa Personal
- **Arquitectura Multi-Espacio con Aislamiento Total**:
  - **🏠 Mi Mapa Personal**: Espacio estrictamente privado (`group_id = NULL`) para guardar sitios, notas y planes propios sin compartirlos con nadie.
  - **🍻 Grupos de Amigos Aislados**: Cualquier usuario puede crear tantos grupos como quiera (con nombre, emoji y descripción) e invitar amigos mediante enlaces mágicos (`/groups/join/[token]`). Cada grupo mantiene su propio catálogo, sus 8 planes base personalizables, sus etiquetas (`scope_key`), listas y filtros guardados sin mezclar datos ni miembros entre grupos.
  - **🌍 Todos mis sitios**: Vista combinada de lectura para consultar de un vistazo tu Mapa Personal junto con todos tus grupos, con insignia del espacio en cada tarjeta y filtro exclusivo por espacio.
- **Selector Rápido de Espacio (Workspace Switcher)**: Conmutador en la cabecera estilo Slack/Notion para saltar en un clic entre cualquiera de tus grupos, tu Mapa Personal o la vista combinada *Todos mis sitios*.
- **Copiar Sitio a Otro Espacio (`📋 Copiar a otro espacio…`)**: Crea una copia independiente de cualquier restaurante en otro grupo o en tu Mapa Personal conservando tu valoración personal, sin vincular ni exponer comentarios de otros grupos.
- **Migración Automática al Grupo «Pinono»**: Migración transparente de todos los usuarios, establecimientos, ocasiones, etiquetas, listas y filtros previos de `v0.1.0` dentro del grupo **«Pinono»**.
- **Eliminación de «Grupos Privados» Heredados v1**: Retiradas las antiguas tablas de compartición cruzada por ficha (`place_group_access` y `place_user_access`) y simplificada `getAllPlaces` a 4 consultas paralelas en bloque.

### 🔓 Registro Público Abierto (`/register`) y Control en `/admin`
- **Página de Registro Público (`/register`)**: Alta abierta con validación, *rate limiting*, soporte de redirección directa a invitaciones de grupo (`callbackUrl`) e inicialización automática del Mapa Personal.
- **Modo de Registro Configurable por Superadmin**: Conmutador instantáneo en `/admin > Configuración` para alternar entre **Registro Abierto** y **Solo por Invitación**.

### 🛡️ Administración por Grupo (`/group-admin`) y Panel `/admin` Escalable en 5 Secciones
- **Panel Dedicado `/group-admin` para Administradores de Grupo**: El creador del grupo y los co-administradores designados cuentan con su propio panel para consultar estadísticas del grupo, editar/fusionar duplicados, gestionar miembros/roles (`Creador` / `Admin grupo` / `Miembro`), aprobar solicitudes de unión, configurar enlaces de invitación revocables, gestionar la **Papelera de sitios (30 días)**, **Exportar el grupo completo**, configurar una **clave propia de Google Places API** y administrar planes/etiquetas propios del grupo (plegados por defecto).
- **Copia Masiva entre Espacios con Detección de Duplicados, Mover y Deshacer**: Desde `/admin > Sitios` y `/group-admin > Sitios` (y al copiar una tarjeta individual) puedes copiar o **mover** varios sitios a otro grupo o Mapa Personal eligiendo entre *Conservar ambos* (`(copia)`), *Reemplazar existente* o *Omitir*, con opción **Deshacer** durante 10 minutos, además de una pestaña **Salud de datos** para corregir enlaces no válidos, coordenadas o campos vacíos.
- **Detectar e Importar al Añadir Locales**: Si el establecimiento ya existe en otro de tus espacios, el formulario `/new` ofrece importar sus datos básicos (nombre, dirección, ciudad, coordenadas y enlace) conservando independientes los planes, etiquetas y comentarios de cada grupo, además de un banner superior con el espacio destino.
- **Baja Segura de Usuarios**: Al eliminar una cuenta con aportaciones en grupos compartidos, el administrador elige si reasignar sus sitios y comentarios al creador de cada grupo o eliminarlos, impidiendo borrar creadores de grupo sin transferir antes la propiedad.
- **API de Google Places por Grupo, Cupos y Caché**: Cada grupo puede usar su propia clave cifrada; sin ella, comparte la clave del proyecto con cupo mensual configurable (`900/mes` global de margen seguro bajo el tope gratuito de 1.000, `50/mes` por grupo), caché global de 30 días y respaldo automático en OpenStreetMap.
- **Compatibilidad de Backups `v0.1.x` y Escalabilidad**: La restauración de copias de seguridad antiguas migra automáticamente los sitios comunitarios a un «Grupo Principal» y filtra columnas eliminadas; además, el selector de espacios en cabecera incluye buscador automático cuando perteneces a más de 5 grupos.
- **Validación de Enlaces Maps y «Buscar en Google»**: Validación en `/new` y edición con opciones *Quitar enlace* / *Mantener igualmente*, enlace efectivo por coordenadas en móvil y acción **Buscar en Google** en el menú `⋮` de cada tarjeta.
- **Estadísticas Personales por Espacio y `SegmentedTabs` Animado**: Selector de espacio y desglose *Mis grupos* en `StatsModal`, leyenda compacta de roles y componente unificado `SegmentedTabs` en todas las pestañas de la app.
- **Reestructuración Escalable de `/admin` en 5 Secciones**:
  - **📊 Resumen** (vista por defecto): KPIs globales, insignia del modo de registro y tarjeta **Top grupos activos** con acceso directo a `/group-admin`.
  - **🍻 Grupos**: Directorio paginado, buscable y ordenable con filtros rápidos (`Todos`, `Con sitios`, `Vacíos`), contador de planes/etiquetas, creación inline de grupos y botón `Administrar →` para gestionar cada grupo y su taxonomía de forma aislada.
  - **👥 Usuarios**: Sub-pestañas **Usuarios** e **Invitaciones de plataforma**, filas compactas con botón **`🍻 N grupos`** que abre el modal **«Grupos y roles de @usuario»** (cambiar rol, expulsar o añadir a grupos) y **leyenda desplegable de permisos** (`SUPERADMIN`, `USUARIO`, `CREADOR`, `ADMIN GRUPO`, `MIEMBRO`).
  - **📍 Sitios**: Moderación global con filtro buscable de **Espacio / Grupo**, país y ciudad, más columna dedicada y ordenable de **Fecha**.
  - **⚙️ Sistema y Auditoría**: Sub-pestañas unificadas para **General y Acceso**, **Datos Demo** y **Auditoría**.
- **Ordenación Alfabética y Columnas Ordenables en Admin**:
  - Selector de **fusionar y reasignar etiquetas/categorías** ordenado estrictamente por orden alfabético (`A-Z`) con contador de sitios.
  - Cabeceras clicables de ordenación ascendente/descendente (`↑`/`↓`) por título/nombre, espacio, ciudad, precio, planes, autor, rol, estado o fecha en todas las tablas de administración.
- **Mejoras de Usabilidad Multi-Grupo y Tarjetas**:
  - **Selectores buscables (`SearchableSelect`)** ordenados alfabéticamente y ajustados al ancho del selector en `/new`, `GroupsModal`, `/group-admin`, `/admin`, `StatsModal`, cabecera y copia individual/masiva (`CopyPlaceModal` / `BulkCopyPlacesModal`).
  - **Modal de Grupos en Acordeón (`GroupsModal`)**: Formulario de creación colapsable, buscador en vivo y tarjetas plegadas por defecto para gestionar decenas de grupos sin scroll interminable.
  - **Tarjetas (`PlaceCard`) Compactas**: Chips de contexto (insignia de grupo y estado *Por descubrir* con borde discontinuo) unificados en la misma fila que categorías y `#tags` con separador vertical, y límite de 5 etiquetas visibles con botón **`+N más` / `Ver menos`**.
  - **Estadísticas Mejoradas en los 3 Niveles**: Progreso de exploración (*Por descubrir* y `% visitado`), desglose colapsable *Mis grupos* y filtro estricto por espacio en `StatsModal`; pulso de 30 días, salud del grupo y distribuciones en `/group-admin`; consumo de Google Places API y grupos activos/vacíos en `/admin`.
  - **Ancho Completo en `/docs` y `/new`**, y pie de página unificado en `/admin` y `/group-admin` con la web principal.

## [0.1.0] - 2026-11-25

Lanzamiento inicial completo de **GastroMap**, plataforma web privada y autohospedada para guardar, organizar, descubrir y decidir sitios donde comer, tapear o tomar algo.

### ✨ Explorador, Búsqueda y Filtros Inteligentes
- **Búsqueda Universal Insensible a Tildes**: Busca instantáneamente por nombre, ciudad, dirección, descripción, notas privadas, etiquetas, planes/ocasiones, comentarios, grupos compartidos y autores (cruzando nombre real, `username` y `@username` tanto del creador como de quienes comentan).
- **Paleta de Comandos (`Ctrl+K` / `⌘+K`)**: Navegación completa por teclado (`↑`/`↓`, `Enter`, `Esc`) para saltar a cualquier sitio (en lista o mapa) o lanzar acciones rápidas.
- **Barra de Experiencia Segmentada con Píldora Deslizante**: Filtra por `Todos`, `Favoritos`, `Quiero ir`, `Ya he ido` y `Por descubrir`, con sincronización bidireccional en la URL y botón **«Compartir vista»**.
- **Filtros Avanzados, Nota Mínima y «Plan con amigos»**:
  - Selectores buscables de países (+195) y ciudades, rangos de precio explícitos (`< 20 €`, `20-30 €`, `30-40 €`, `> 40 €`, `???`), nota mínima (`★ 7+`, `★ 8+`, `★ 9+`), 8 planes/ocasiones por defecto personalizables y etiquetas.
  - **Filtro «Plan con amigos»**: Elige con qué usuarios sales y filtra locales con **11 modos** (con iconos y descripción dinámica): *Pendiente o por descubrir*, *Todos quieren ir*, *Alguno quiere ir sin probar*, *Alguno quiere ir aunque otro ya fue*, *Favorito de alguno*, *Favorito de todos*, *Favorito de alguno, nuevo para otros*, *Bien valorado por alguno (8+)*, *Probado por alguno, nuevo para otros*, *Visitado por todos* y *Añadidos por el grupo*.
  - **Filtros guardados (`💾`)**, estado vacío accionable con chips removibles, **Asistente de Decisión** paso a paso, **Modo Indecisión (`🎲 Al azar`)** y **Comparador lado a lado (`⚖️`)** de hasta 3 locales con ruta multi-parada en Google Maps.

### 🗺️ Mapa Interactivo, Geolocalización y Scraper de Enlaces
- **Mapa Leaflet con OpenStreetMap / PostGIS**: Clustering espacial dinámico, pines con estado personal, cálculo de distancia **«Cerca de mí»** (radio configurable), liberación inmediata de foco al pinchar en el mapa y modo **«Deslizar lista»** por defecto en móvil.
- **Alta Ultrarrápida (`/new`) y Web Share Target**: Comparte enlaces directamente desde Google Maps, Instagram o TikTok; resuelve redirecciones (`maps.app.goo.gl`, `g.co/kgs`, `share.google`), extrae coordenadas, sugiere planes automáticamente, evita descripciones genéricas (`"Bar"`, `"Restaurante"`) y detecta direcciones para no usarlas como nombre del local.
- **Enriquecimiento Opcional con Google Places API**: Clave configurable desde `/admin > Configuración` con guía integrada y botón de prueba en vivo, manteniendo OpenStreetMap / Nominatim como respaldo gratuito.

### 🔖 Colección Personal, Listas Compartibles y Comentarios
- **Colección Privada por Usuario**: Favoritos, estado personal (`Pendiente` / `Ya he ido`), valoración privada (`Mi nota`, 1 al 10) y notas privadas editables inline visibles únicamente para su autor.
- **Comentarios Colaborativos**: Hilo de reseñas con formato enriquecido, detección automática de enlaces, pestañas animadas (`Todos`, `Privadas`, `Comunidad`) y compositor desplegable en móvil. Los administradores pueden editar o eliminar cualquier comentario para moderación.
- **Listas / Colecciones Compartibles (Guías Personales)**: Crea listas temáticas (*«Ruta de tapas por Granada»*, *«Viaje a Lisboa»*), reordena paradas (`↑`/`↓`) y activa un **enlace público de solo lectura (`/guide/[slug]`)** accesible sin registro con mapa interactivo, paradas numeradas, metadatos Open Graph y botón **«Ruta en Google Maps»**.

### 👥 Grupos Privados, Invitaciones y Privacidad
- **Acceso Cerrado por Invitación**: Asistente inicial `/setup` para el primer administrador y registro posterior solo mediante enlaces de invitación privados (`/invite/[token]`) con caducidad y revocación anticipada.
- **Grupos Privados de Compartición**: Crea grupos cerrados con enlaces de unión (`/groups/join/[token]`), límite de usos, caducidad configurable y matriz acumulativa de permisos en servidor.

### 📱 Experiencia Móvil (PWA), Modo Offline y Micro-interacciones
- **Diseño Stitch Mobile-First**: Cabecera compacta, buscador píldora con conmutador `Lista / Mapa`, mapa superior + *Bottom Sheet* superpuesto, botón flotante **FAB «Añadir sitio»**, barra de navegación inferior fija (`Explorar`, `Añadir`, `Estadísticas`, `Menú`) y todos los modales unificados como **bottom-sheets con tirador superior y cierre deslizable (swipe-to-close)**.
- **PWA con Caché Offline y Cola de Escritura (IndexedDB)**: Instalable en iOS/Android con Service Worker (`/sw.js`), cola offline idempotente para favoritos, estados y valoraciones con sincronización automática al reconectar, y botón **«Limpiar caché»**.
- **Modo Claro / Oscuro y Micro-interacciones**: Cambio de tema con **View Transitions API**, tipografía **Plus Jakarta Sans**, iconografía unificada en **Google Material Symbols Outlined**, píldoras deslizantes, contadores animados y respeto a `prefers-reduced-motion`.

### 📊 Estadísticas Personales, «Wrapped» Anual e Importación / Exportación
- **Panel de Estadísticas y «Wrapped» Anual**: KPIs personales, ciudades favoritas, especialidades y tarjeta resumen anual descargable y compartible.
- **Importación y Exportación Multi-formato**: Exportación en **PDF nativo (A4 imprimible), JSON, CSV, GeoJSON, KML y GPX**; importación desde **JSON, GeoJSON, Google Takeout, KML, GPX y CSV** con detector de duplicados, vista previa y plantillas descargables.

### 🛠️ Panel de Administración (`/admin`), Auditoría y Backups
- **Panel Dedicado `/admin`**: Analítica global en tiempo real, tabla paginada de establecimientos (con edición, fusión de duplicados, borrado y backup por lote), gestión completa de usuarios, taxonomía (categorías con selector de emojis + Material Symbols, etiquetas, fusión y limpieza de vacías), invitaciones y generador/borrador selectivo de datos demo.
- **Entrar como Usuario (Suplantación Segura)**: Botón **«Entrar como»** en `/admin > Usuarios` con barra superior fija (**Top Alert**) indicando la cuenta activa y retorno en un clic a tu sesión de administrador.
- **Registro de Auditoría Completo y Limpieza**: Trazabilidad de acciones críticas (sitios, comentarios, usuarios, invitaciones, grupos, listas, ajustes, backups y suplantaciones) con buscador avanzado, etiquetas legibles y botones de purga (`Limpiar > 30d`, `Limpiar > 90d`, `Vaciar todo`).
- **Backups y Restauración Integral JSON (`/api/admin/backup`)**: Descarga y restauración completa de todas las tablas conservando la sesión activa del administrador (incluso al migrar entre instalaciones con distinto UUID) y zona de peligro para reseteo completo.

### 🌐 Internacionalización (i18n), Documentación y Versionado
- **Multi-idioma Extensible (Español / Inglés)**: Más de 1.000 claves sincronizadas entre `es.json`, `en.json` y `translations.csv` (`npm run i18n:export`, `i18n:import`, `i18n:check`) y selector escalable `LanguageSelector`.
- **Centro de Documentación Integrado (`/docs`)**: Visor Markdown completo (badges, tablas, enlaces, anclas, bloques de código y pestañas con píldora deslizante) para *Guía de uso*, *Changelog* y *README* en español e inglés.
- **Aviso Automático de Nueva Versión**: Comprobación en segundo plano contra GitHub Releases (`/api/version`) con píldora interactiva en la cabecera y tarjeta de versión con botón **«Comprobar ahora»** en `/admin > Configuración`.

### 🛡️ Seguridad y Arquitectura
- **Stack Moderno y Alto Rendimiento sin N+1**: Next.js 15 (App Router), TypeScript, Drizzle ORM, PostgreSQL + PostGIS (Docker) y Tailwind CSS, con carga de catálogo en 5 consultas paralelas `inArray`, deduplicación por petición (`React.cache`), `UPSERT` atómico e interfaz instantánea (`0 ms` sin revalidación completa de ruta) en micro-interacciones personales, *code-splitting* dinámico (`next/dynamic`) de todos los modales y renderizado optimizado con `React.memo` + `useDeferredValue`.
- **Seguridad Reforzada y Suite de Tests**: Contraseñas hasheadas con **Argon2id**, sesiones en cookies `HttpOnly`, *rate limiting* en memoria para login/registro, cabeceras HTTP estrictas (CSP, HSTS, X-Frame-Options) y batería de tests automatizados de unidad, calidad de ingeniería, backups, auditoría, suplantación y guías públicas.
