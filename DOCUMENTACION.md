# Guía y Documentación de GastroMap 🍽️

Bienvenido a la guía oficial de usuario, administración y despliegue de **GastroMap** (`v0.9.x`), la plataforma para guardar en segundos los sitios que te recomiendan, compartir listas sin obligar a nadie a registrarse y decidir en grupo dónde ir.

---

## 📋 Índice
1. [Modos de uso y enlaces clave](#1-modos-de-uso-y-enlaces-clave)
2. [Requisitos previos y despliegue con Docker](#2-requisitos-previos-y-despliegue-con-docker)
3. [Configuración inicial y primer administrador](#3-configuración-inicial-y-primer-administrador)
4. [Módulos y funcionalidades](#4-módulos-y-funcionalidades)
5. [Apunte rápido («Por completar»)](#5-apunte-rápido-por-completar)
6. [Listas, guías públicas y visor sin servidor](#6-listas-guías-públicas-y-visor-sin-servidor)
7. [Espacios, grupos privados e invitaciones](#7-espacios-grupos-privados-e-invitaciones)
8. [Mapa interactivo y geolocalización (PostGIS)](#8-mapa-interactivo-y-geolocalización-postgis)
9. [Importación, exportación y administración](#9-importación-exportación-y-administración)
10. [Internacionalización (i18n)](#10-internacionalización-i18n)
11. [Seguridad, privacidad y licencias](#11-seguridad-privacidad-y-licencias)
12. [App Android (Modo Local vs Modo Servidor)](#12-app-android-modo-local-vs-modo-servidor)
13. [Versionado y desarrollo](#13-versionado-y-desarrollo)
14. [Preguntas frecuentes (FAQ)](#14-preguntas-frecuentes-faq)

---

## 1. Modos de uso y enlaces clave

GastroMap se adapta a cómo quieras usarlo:

- **Para mí (App Android — Modo Local):** personal, offline, sin cuenta ni servidor. Tus sitios, listas, notas y apuntes viven en tu móvil.
- **Para mi grupo (Servidor propio Docker):** tu propia instancia privada. Cada amigo puede entrar desde el navegador (web/PWA) o conectando la app Android en **Modo Servidor**.

### Documentación complementaria
- [SELF_HOSTING_ES.md](SELF_HOSTING_ES.md) — Guía avanzada de despliegue, Caddy/Traefik/Nginx Proxy Manager, copias `pg_dump` y operación.
- [PRIVACY_ES.md](PRIVACY_ES.md) — Qué datos salen del dispositivo o servidor, cuándo y cómo desactivarlo.
- [SECURITY_ES.md](SECURITY_ES.md) — Medidas de seguridad, alcances y reporte privado de vulnerabilidades.
- [CONTRIBUTING_ES.md](CONTRIBUTING_ES.md) — Cómo contribuir y tabla de licencias por carpeta.
- [CHANGELOG_ES.md](CHANGELOG_ES.md) — Historial completo de versiones y cambios.
- [SPONSORS.md](SPONSORS.md) — Patrocinadores y formas de apoyar el proyecto.

---

## 2. Requisitos previos y despliegue con Docker

### Requisitos
- Un servidor, mini-PC, NAS o VPS con **Docker Engine** (24+) y **Docker Compose**.
- **512 MB de RAM** libre mínima (**1 GB** recomendado).
- Puerto `3000` (o el externo que configures, ej. `3007:3000`).
- Recomendado: proxy inverso con HTTPS (**Caddy**, **Traefik** o **Nginx Proxy Manager**).

### Producción (`docker-compose.yml`)
El archivo `docker-compose.yml` utiliza la imagen publicada (`alebupal/gastromap:latest`), incluye `healthcheck` en `app` (`/api/health`) y **exige** definir `POSTGRES_PASSWORD` y `SESSION_SECRET` (sin valores inseguros por defecto):

1. Copia `.env.example` a `.env` y genera tus secretos:
   ```bash
   cp .env.example .env
   openssl rand -hex 24   # para POSTGRES_PASSWORD
   openssl rand -hex 32   # para SESSION_SECRET
   ```
2. Levanta los servicios:
   ```bash
   docker compose up -d
   ```
3. Accede desde `http://IP_DE_TU_SERVIDOR:3007` o mediante tu dominio HTTPS.

> **Desarrollo local:** usa `docker-compose.dev.yml` (arrancado automáticamente por `npm run dev`). Para ejemplos de proxy inverso, copias `pg_dump` y restauración, consulta [SELF_HOSTING_ES.md](SELF_HOSTING_ES.md).

> **Sin servidor propio (PaaS):** también puedes revisar [docs/ONE_CLICK_DEPLOY.md](docs/ONE_CLICK_DEPLOY.md) para desplegar con PostgreSQL + PostGIS.

---

## 3. Configuración inicial y primer administrador

Al abrir por primera vez una instancia limpia:

1. La app detecta que no existen usuarios y redirige a `/setup`.
2. Crea la cuenta del **Superadministrador** (`@usuario`, nombre, correo y contraseña protegida con **Argon2id**).
3. **Por seguridad, el registro público queda desactivado por defecto (modo *solo por invitación*).**
   - Puedes invitar a tus amigos con enlaces de invitación de grupo (`/groups/join/[token]`) o invitaciones de plataforma.
   - Si deseas abrir el registro público (`/register`), actívalo explícitamente en `/admin > Sistema y Auditoría > General y Acceso`.

---

## 4. Módulos y funcionalidades

### Explorador gastronómico
- **Búsqueda universal y paleta de comandos (`Ctrl+K` / `⌘+K`):** busca por nombre, ciudad, dirección, notas, etiquetas, planes, platos estrella y comentarios.
- **Selectores de experiencia combinables:**
  - `Todos`, `Quiero ir`, `Favoritos`, `Ya he ido` y `Por descubrir` (combinables entre sí).
  - Chips de filtros activos con cierre directo (`✕`), **Compartir vista** (URL con filtros sincronizados) y **Mis filtros** (menú desplegable / hoja inferior con **resumen en lenguaje natural** de cada filtro y **buscador automático** si guardas 4 o más).
  - **Cerrados visibles/ocultos:** píldora con icono de ojo junto al contador (`1 cerrado` / `Ocultar cerrados (1)`); al mostrarlos aparecen siempre al final de la lista.
- **Filtros avanzados:**
  - País (`+195`), ciudad, municipio, rangos de precio (`< 20 €`, `20–30 €`, `30–40 €`, `> 40 €`), nota mínima (`7+`, `8+`, `9+`), **comentarios mínimos** (`1+`, `2+`, `4+`, `6+`), planes/ocasiones y `#etiquetas` (las opciones seleccionadas aparecen siempre al principio).
  - **Platos estrella («Qué pedir»):** interruptor **Con platos estrella**; al activarlo se despliegan el buscador y los distintos platos estrella guardados.
  - **Plan con amigos** (11 modos combinables: *Todos quieren ir*, *Favorito de alguno*, *Bien valorado (8+)*, *Probado por alguno y nuevo para otros*, etc.).
  - **Para ahora** (interruptor que filtra según franja horaria; vuelve a pulsarlo para quitarlo) y **Joyas del grupo** (sitios con nota `8+` de otros miembros que aún no has probado).
  - **Locales cerrados permanentemente:** ocultos por defecto; activables desde *Filtros*.
- **Ordenación:** recientes, nota, precio, distancia o **Para ti (Tus gustos)**, que prioriza recomendaciones afines a tus favoritos y mejor valorados.
- **Modos de vista:** **Lista**, **Grid** (2 columnas en móvil y hasta 4 en escritorio), variantes **compactas** y botón **Ocultar mapa** en escritorio.

### Tarjetas de locales, comentarios y ficha enriquecida
- Avatar por categoría o iniciales, dirección con copia en un toque, **sedes múltiples agrupadas (`📍 N sedes`)** con pines independientes en el mapa, precio codificado por color y estado rápido (`Pendiente`, `Ya he ido`, `Mi nota`).
- **Recordatorio post-visita:** al marcar un sitio como visitado sin valoración, puedes puntuar (`1–10`), añadir una frase rápida u omitir los avisos pendientes.
- **Comentarios y nota privada:** pestañas (`Todos`, `Privadas`, `Comunidad`) siempre accesibles para añadir un comentario rápidamente desde cualquier tarjeta. Los administradores pueden moderar comentarios (con registro en auditoría).
- **«Qué pedir» (platos estrella):** recomendaciones concretas de platos con votos `👍` visibles en la tarjeta, buscables y filtrables.
- **Acciones rápidas:** **Cómo llegar** (Google Maps, Apple Maps, Waze, copiar coordenadas), **Compartir** (WhatsApp, Instagram, enlace de ficha pública `/p/[id]` con Open Graph y copiar datos con coletilla de GastroMap) y menú `⋮` agrupado (**Organizar**, **Descubrir**, **Gestionar**).

### Decidir dónde ir y vida en grupo
- **Al azar:** tres modos para decidir rápido: **Ruleta**, **Torneo 1 vs 1** (eliminatorias entre candidatos) y **Plan completo** (encadena 2–3 paradas cercanas con distancias y ruta).
- **Asistente de decisión:** filtro guiado paso a paso (presupuesto, plan, ciudad, distancia, lista o *nuevo para todo el grupo*).
- **Comparador lado a lado (`⚖️`):** hasta 3 locales simultáneos con envío directo a WhatsApp o creación de encuesta.
- **Votaciones en vivo (`🗳️ Votar` — exclusivo de servidor):** encuestas rápidas con 2–8 opciones, voto simple o múltiple, desempate al azar, enlace directo (`/?poll=<id>`) y envío a WhatsApp.
- **Actividad reciente (`🔔` — exclusivo de servidor):** resumen de nuevos locales, reseñas y votaciones de tus grupos.
- **Estadísticas (`📊 Stats`), Pasaporte y Wrapped:** KPIs, progreso de exploración, países/ciudades visitadas, ranking amistoso del grupo y **Top platos**.

---

## 5. Apunte rápido («Por completar»)

¿Te recomiendan un sitio tomando algo y no quieres rellenar dirección, mapa ni categorías en ese momento?

- Desde **Añadir → Apunte rápido** puedes guardar una nota libre en 2 segundos (ej.: *«Restaurante Juni, recomendado por Martínez»*).
- El apunte **no ensucia el mapa, los filtros ni las estadísticas**.
- Aparece en la píldora **`Por completar (N)`** del explorador (y siempre accesible desde el menú `⋯`).
- Desde la bandeja puedes:
  - **Completar sitio:** abre `/new` separando automáticamente el posible nombre y la nota completa; al guardar el sitio, el apunte se elimina solo.
  - **Buscar en Maps:** abre una búsqueda directa para localizar la dirección.
  - **Editar** o **Descartar**, mostrando además la fecha relativa (*Hoy*, *Ayer*, *Hace N días*).
- En **Android**, compartir texto suelto (sin URL) desde WhatsApp o Notas hacia GastroMap abre directamente el modo *Apunte rápido*.

---

## 6. Listas, guías públicas y visor sin servidor

- **Gestión intuitiva (`Mis listas y guías`):**
  - Al crear una lista manual se abre automáticamente el selector *Añadir / quitar sitios*.
  - Cada tarjeta cerrada muestra 3 acciones claras: **`+ Añadir sitios` / `Ver / editar sitios ⌄`**, **`Compartir ▾`** (*Copiar enlace*, *Abrir guía*, *WhatsApp*, *Story PNG* con 3 temas y enlace `#hash`) y **`⋯`** (*Filtrar en mapa*, *PDF*, *Calendario `.ics`*, *`.gastromap`*, *Offline*, *Duplicar*, *Editar nombre* y *Eliminar*).
- **Itinerarios y autolistas:**
  - Reordena paradas manualmente (`↑`/`↓`), ordénalas **por cercanía** y asigna jornada libre y nota breve (**`Ruta Día X`**).
  - Crea **autolistas** (listas dinámicas) que incorporan automáticamente los sitios nuevos que cumplan sus filtros.
- **Guías públicas (`/guide/[slug]`):** enlace de solo lectura con mapa y línea de ruta (`Polyline`), checklist local de viaje, conmutador *Itinerario por días / Lista completa*, votos **▲ Up**, **Guardar en mi GastroMap** y exportación a **PDF editorial**, **Story PNG (`1080×1920`)**, **Viaje `.ics`** y **`.gastromap`**.
- **Visor sin servidor (`/view`):** abre archivos o enlaces comprimidos `#hash` (`view.html#hash`) sin necesidad de cuenta ni backend, con botón de importación directa a la app Android (`gastromap://import`).
- **Explorar listas (`/explore` — opcional):** el administrador puede activarlo en `/admin > Sistema y Auditoría > General y Acceso` para descubrir listas públicas (*En tendencia*, *Recientes*, *Top votadas*).

---

## 7. Espacios, grupos privados e invitaciones

GastroMap separa los datos en **espacios 100 % aislados**:

- **Mi Mapa Personal:** privado solo para ti (`group_id = NULL`).
- **Mis Grupos de Amigos:** cada grupo tiene sus propios sitios, miembros, listas, categorías y etiquetas.
- **Todos mis sitios:** vista combinada de solo lectura con insignia de origen por tarjeta.
- **Copiar o mover sitios entre espacios:** individual o masivo desde `/admin` y `/group-admin`, con resolución de duplicados y opción *Deshacer*.
- **Invitaciones (`/groups/join/[token]`):** enlaces con caducidad configurable (o sin caducidad), límite de usos (o ilimitados), revocación, aprobación opcional, código QR, tarjeta Open Graph (`1200×630`) y registro de qué usuarios (`@usuario`) canjean cada enlace. Quien no tenga cuenta puede registrarse directamente desde la invitación del grupo.
- **Roles:**
  - Globales: `SUPERADMIN` y `USUARIO`.
  - Por grupo: `CREADOR`, `ADMIN GRUPO` y `MIEMBRO`.
- **Panel de grupo (`/group-admin`):** cabecera unificada con el mismo **menú de usuario** que Superadmin (avatar, rol, acceso a Explorador, Administración si eres superadmin, Documentación y cierre de sesión), estadísticas, copia/movimiento masivo, **Salud de datos** (posibles duplicados, mismo nombre y agrupación de sedes), **Papelera de 30 días**, miembros/invitaciones (con QR), **taxonomía propia** (búsqueda por **nombre y sinónimos**, editor de sinónimos y herramientas IA separadas: **`Detectar duplicadas`** y **`Detectar sinónimos`**, ambas con checkboxes por etiqueta para elegir exactamente cuáles unificar) y ajustes (exportación y clave propia cifrada de Google Places API).

---

## 8. Mapa interactivo y geolocalización (PostGIS)

- **PostGIS (`geography(Point, 4326)`):** consultas espaciales rápidas por radio y distancia.
- **Cerca de mí y «Fijar punto»:** busca en un radio desde tu GPS o desde cualquier punto marcado manualmente (con acceso directo *Añadir sitio aquí*).
- **Clustering dinámico, «Buscar en esta zona» y capas:** **Callejero (OpenStreetMap)**, **Oscuro** (sincronizado automáticamente con el tema) y **Satélite (Esri)**, sin API keys obligatorias.
- **Resolución inteligente y anti-duplicados:** acepta enlaces cortos (`maps.app.goo.gl`, `g.co/kgs`, `share.google`), Apple Maps y coordenadas (`lat, lng`). Detecta duplicados por enlace/Place ID, nombre o proximidad y permite añadir sucursales como **sede adicional**.

---

## 9. Importación, exportación y administración

### Formatos soportados
- **Exportación:** **PDF**, **JSON**, **CSV**, **GeoJSON**, **KML**, **GPX**, **Calendario `.ics`**, **Story PNG** y **`.gastromap`**.
- **Importación:** `.json`, `.geojson`, `.kml`, `.gpx`, `.csv` (incluido **Google Takeout / Google Maps**) y **pegado en bloque** de hasta 20 enlaces o coordenadas.

### Panel Superadmin (`/admin`)
Organizado en 5 secciones: **Resumen**, **Grupos**, **Usuarios** (con invitaciones de plataforma, baja segura con `@usuario_eliminado` y «Entrar como»), **Sitios** (moderación global, Salud de datos y Papelera paginada) y **Sistema y Auditoría** (General y Acceso, Demo, Backups JSON y Auditoría).

- **Alerta de secretos por defecto o débiles:** si en producción se detectan placeholders o valores débiles en `SESSION_SECRET` o `POSTGRES_PASSWORD` / `DATABASE_URL`, `/admin` muestra un aviso crítico (sin exponer el valor real).
- **Inteligencia Artificial opcional (BYOK):** tarjeta **Inteligencia Artificial** en `/admin → Sistema y Auditoría` bajo *Configuración y Mapas*. Compatible con **Google Gemini, OpenAI, Groq, OpenRouter** (modelos `:free`) y **Ollama**, con carga automática de modelos en vivo, prueba de conexión, claves cifradas con **AES-256-GCM** y panel de **Uso y gasto estimado** (tokens reales entrada/salida, mensual y acumulado, con botón de reinicio).
  - **En el buscador y listas:** toggle `✦ IA` (incl. detección de *«cerca de mí»* y barrios/zonas), apuntes rápidos **Con IA**, **Resumir con IA** en comentarios, **Organizar con IA** en listas (2–3 días), **Comparar con IA** (pros/contras, presupuesto y copia para WhatsApp) y **Extraer con IA** en importación.
  - **Auditoría IA de fichas (`Completar / Auditar con IA`):** al pulsar el botón en *Editar sitio*, la IA analiza el nombre, ciudad, notas y estado actual teniendo en cuenta **todos tus sinónimos de etiquetas** (ej. `cookies` → `galletas`, `cheesecake` → `tartadequeso`) y aplicando una regla estricta: **los platos concretos (`croquetas`, `codillo`, `torrija`…) van a *Platos destacados*, nunca a *Etiquetas***. Antes de guardar abre una **vista previa interactiva con checkboxes** para aceptar o descartar uno a uno:
    - **Etiquetas sugeridas para añadir** (`+tag`) y **etiquetas actuales que conviene quitar** (`-tag`).
    - **Platos destacados** separados de las etiquetas.
    - **Ocasiones sugeridas**, **rango de precio estimado** y **nota resumen**.
    - Si la búsqueda web está activa: **ubicación verificada** (`dirección`, `ciudad` y `coordenadas`, pre-marcada solo si tu ficha no las tiene), aviso **`Posiblemente cerrado`** (con motivo breve y checkbox para marcar `isClosed`) y enlaces a las **Fuentes consultadas**.
  - **Búsqueda web opcional al auditar sitios (3 modos en Superadmin):**
    - **Desactivada** (por defecto): la IA solo audita la coherencia con el texto y taxonomía existentes.
    - **Gemini (nativo):** usa **`google_search` grounding** con la misma clave API de Gemini, **sin Docker extra y sin otra API key** (se ejecuta al pulsar *Completar / Auditar con IA* y al añadir un sitio si está activo; ten en cuenta que Google suele exigir facturación vinculada para grounding por API). También funciona en **Android Modo Local** si tienes conexión.
    - **SearXNG (opcional):** pre-búsqueda gratuita en una instancia opcional de **SearXNG** compatible con **cualquier proveedor** (incluyendo **Gemini en capa gratuita**, Ollama, Groq, OpenRouter u OpenAI). Se define en `docker-compose.yml` bajo `profiles: ["websearch"]` para que no se instale si no lo quieres; para activarlo usa `docker compose --profile websearch up -d`, selecciona **`SearXNG (opcional)`** en *Ajustes de IA*, deja `http://searxng:8080` y pulsa **`Probar`**. En Android Local solo funciona si apuntas a una URL externa propia.
    - Por seguridad, GastroMap **nunca** monta el socket de Docker (`/var/run/docker.sock`): el panel decide si usar el servicio y comprueba su conectividad, mientras que el arranque del contenedor lo controlas tú desde Docker.
  - **Auditoría IA en lote y filtro «Incompletos»:** en *Tabla Sitios* (y *Gestión local* en Android) puedes filtrar con 1 clic los locales **Incompletos** (sin precio `???`, sin descripción o sin etiquetas) y pulsar **`Auditar IA ({n})`** para revisarlos secuencialmente con checkboxes antes de guardar.
  - **Botón rápido de Inicio y menú unificado:** tanto `/admin` como `/group-admin` incluyen un botón **`home`** para volver al Explorador en 1 toque y comparten el menú de usuario deslizable desde abajo en móvil con atajos a *Listas*, *Grupos*, *Estadísticas*, *Perfil*, *Explorar*, *Documentación* y *Limpiar caché*.
  - **Taxonomía IA en dos botones separados (`Etiquetas`):**
    - **`Detectar duplicadas`:** agrupa únicamente erratas, plurales/singulares, tildes y variantes ortográficas para fusionarlas en una etiqueta canónica.
    - **`Detectar sinónimos`:** agrupa equivalencias semánticas y traducciones (`cookies` ↔ `galletas`, `cocktail` ↔ `cócteles`) para guardarlas como **sinónimos** dentro de la etiqueta destino.
    - Ambas vistas incluyen **checkboxes por etiqueta** dentro de cada grupo para decidir exactamente cuáles se unifican. La pestaña **Planes / Ocasiones** ya no muestra el panel de etiquetas duplicadas.
- **Alerta de `admin / admin`:** aviso si la cuenta `admin` conserva la clave por defecto fuera del modo demo auto-reiniciable.
- **Recuperación CLI en Docker:**
  ```bash
  docker compose exec app node scripts/reset-admin-password.mjs --password "TuNuevaClaveSegura"
  ```
- **Entorno demo y auto-reinicio:** carga o limpia un entorno demo completo (4 grupos, 41 sitios, 7 guías públicas en `/explore`, `demo / demo` y `admin / admin`), con reinicio automático opcional y bloqueo mediante PIN maestro o variables de entorno.
- **Actualizaciones:** comprobación automática de GitHub Releases (`/api/version`) y aviso en cabecera.

---

## 10. Internacionalización (i18n)

- Idiomas activos: **Español (`es`)** e **Inglés (`en`)**.
- Diccionarios en `src/locales/es.json`, `src/locales/en.json` y sincronización tabular en `src/locales/translations.csv`.
- Comandos útiles:
  ```bash
  npm run i18n:export   # JSON → translations.csv
  npm run i18n:import   # translations.csv → JSON
  npm run i18n:check    # Verifica que no falte ninguna clave
  ```

---

## 11. Seguridad, privacidad y licencias

- **Autenticación y sesiones:** contraseñas con **Argon2id**, cookies `HttpOnly` / `SameSite` / `Secure` (tras HTTPS) y *rate limiting* en autenticación.
- **Protección web:** cabeceras estrictas (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `CSP`), anti-SSRF en resolución de enlaces externos, aislamiento estricto por espacio y auditoría (`audit_logs`).
- **Claves cifradas:** las API keys opcionales de Google Places y proveedores de IA se cifran con **AES-256-GCM**.
- **Privacidad y conexiones salientes:** tabla detallada en [PRIVACY_ES.md](PRIVACY_ES.md).
- **Licencia dual:** web/servidor/landing bajo **GPL-3.0-or-later**; app Android (`android-app/`) **All rights reserved** (detalle en [CONTRIBUTING_ES.md](CONTRIBUTING_ES.md)).

---

## 12. App Android (Modo Local vs Modo Servidor)

- **Modo Local (offline):** tus datos se guardan en SQLite local dentro del móvil (con cola serializada y fuentes/iconos 100 % offline), sin cuenta ni servidor. Incluye **Apunte rápido / Por completar**, **multisede**, **buscador Photon + Nominatim deduplicado con autocompletado en «Nombre del sitio»**, **Listas**, **Estadísticas por año**, **Panel Administrar** (con **Salud de datos**, **Papelera**, **Importar / Restaurar JSON v3 completo** —sitios, platos, listas, filtros guardados, apuntes, ocasiones y etiquetas con sinónimos—, botón **Ver / Editar** en *Sitios* y pestaña **`APIs e IA`** para guardar tu clave de IA, selector de **búsqueda web al auditar** —**Gemini nativo** funciona directamente desde el móvil con internet; **SearXNG** solo si indicas una URL externa— y/o **Google Places API (New)** con límite mensual, contador de caché y gasto estimado en SQLite nativo), resolución de enlaces cortos de Maps, apertura directa de archivos `.gastromap` e importación desde el visor web (`gastromap://import`).
- **Modo Servidor:** conéctate a tu instancia Docker desde el menú del avatar (o desde `/login`) para acceder a grupos privados, votaciones, feed de actividad y guías públicas, cargándose dentro de la propia app sin abrir Chrome.
- **Menús y modales táctiles:** en móvil, todos los menús contextuales y modales se abren desde abajo (*bottom-sheets*) con bloqueo de scroll del fondo y arrastre suave desde el borde gris superior para cerrarlos.
- **Enlaces externos en el navegador:** enlaces `http://`/`https://` externos (GitHub, web oficial, PayPal, Google Play, WhatsApp o Instagram) se abren en Chrome / tu navegador externo en lugar del `WebView`.
- **Documentación offline:** disponible dentro de la propia app sin conexión.

---

## 13. Versionado y desarrollo

El proyecto usa una única fuente de verdad de versión (`package.json` + `scripts/bump-version.mjs`):

```bash
npm run bump -- 0.8.8    # Sincroniza package.json, android-app/, READMEs y landing (incl. subpáginas)
npm run version:check    # Comprueba que todas las versiones coincidan
npm run preflight        # version:check + i18n:check + security:check + tsc (web y Android) + eslint + tests
npm run security:check   # Escaneo estático de seguridad
npm test                 # Suite de tests (Node test runner)
```

---

## 14. Preguntas frecuentes (FAQ)

### ¿El registro está abierto al instalar Docker?
No. Desde `v0.8.6` el registro es **solo por invitación por defecto**. Si quieres permitir altas abiertas, actívalo en `/admin > Sistema y Auditoría > General y Acceso`.

### ¿Puedo usar GastroMap sin montar un servidor?
Sí. En Android puedes usar el **Modo Local** completamente offline y sin cuenta.

### ¿Qué diferencia hay entre `docker-compose.yml` y `docker-compose.dev.yml`?
`docker-compose.yml` es para **producción** (imagen publicada, secretos obligatorios y healthcheck en `app`). `docker-compose.dev.yml` es para **desarrollo local**.

### ¿Cómo hago copias de seguridad fiables?
Desde `/admin` tienes backup/restauración en JSON, y para producción se recomienda combinarlo con `pg_dump` programado tal como se detalla en [SELF_HOSTING_ES.md](SELF_HOSTING_ES.md).

### ¿Dónde reporto un fallo o una vulnerabilidad?
- Fallos y sugerencias: [GitHub Issues](https://github.com/alebupal/GastroMap/issues).
- Vulnerabilidades de seguridad: consulta [SECURITY_ES.md](SECURITY_ES.md).
