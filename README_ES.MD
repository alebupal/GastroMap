# GastroMap 🍽️

[![Version](https://img.shields.io/badge/version-0.8.6-blue.svg)](https://github.com/alebupal/GastroMap/releases)
[![Docker Hub](https://img.shields.io/docker/pulls/alebupal/gastromap.svg)](https://hub.docker.com/r/alebupal/gastromap/)
[![Donate PayPal](https://img.shields.io/badge/Donate-PayPal-orange.svg)](https://www.paypal.me/alebupal)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)

**GastroMap** es una aplicación web privada y autohospedada diseñada para guardar, organizar, descubrir y decidir sitios donde comer, tapear o tomar algo con amigos, pareja o familia.

Diseñada con un enfoque **mobile-first** e instalable como **PWA**, permite añadir lugares en cuestión de segundos (incluso compartiendo directamente desde Google Maps, Instagram o TikTok) y resolver la eterna pregunta de *«¿dónde vamos hoy?»* mediante filtros guiados por cercanía, ocasión, presupuesto o eligiendo al azar con un dado.

### 🌐 Web del Proyecto y Demo en Vivo

* **Web oficial (Landing y Documentación):** https://gastromap.duckdns.org/
* **Demo interactiva en vivo:** https://demo.gastromap.duckdns.org/ *(se reinicia automáticamente de forma periódica dejando únicamente el pack de demostración completo)*
* **Credenciales de acceso a la demo:**
  * **Superadmin:** usuario `admin` · contraseña `admin` *(acceso completo a `/admin`, usuarios, Salud de datos y auto-reinicio)*
  * **Usuario normal:** usuario `demo` · contraseña `demo` *(explorar grupos y Mapa Personal, votar encuestas, rutas de viaje y multisede)*

---

### 📸 Capturas

| Mapa interactivo (claro) | Mapa interactivo (oscuro) |
| :---: | :---: |
| ![GastroMap claro](landing/shot-home.png) | ![GastroMap oscuro](landing/shot-home-dark.png) |
| **Torneo gastronómico** | **Resumen anual (Wrapped)** |
| ![Torneo gastronómico](landing/shot-torneo.png) | ![GastroMap Wrapped](landing/shot-wrapped.png) |

---

## ✨ Características Principales

* **➕ Alta ultrarrápida de sitios:**
  * Compatible con **Web Share Target API**: Comparte un enlace desde Google Maps o redes sociales y abre la ficha al instante en el móvil.
  * Banner superior con el espacio destino (*«Se añadirá a…»*), detección automática si el local ya existe en otro de tus espacios para **importar sus datos básicos**, **bloqueo preventivo de duplicados y detección inteligente por nombre base/franquicia o cercanía (también sobre sedes adicionales)** (ofreciendo en vivo y al guardar **añadir como dirección adicional** en el local existente o guardar aparte), resolución automática de enlaces de Google Maps (`maps.app.goo.gl`, `google.com/maps`, `share.google`), **Apple Maps** y **coordenadas directas** (`lat, lon`) con respaldo en móvil, y opción **Buscar en Google** en cada tarjeta.
  * Soporte opcional de **Google Places API (New)** con **clave propia cifrada por grupo**, cupos mensuales configurables (`900/mes` global, `50/mes` por grupo), caché global de 30 días y respaldo automático gratuito con OpenStreetMap + Open Graph.
  * Clasificación ágil por 8 planes por defecto (*Desayuno / Brunch, Tapear / Cañas, Comer / Cenar, Informal / Rápido, Café / Merienda, Copas / Cócteles, Cita / Especial, Grupos / Celebración*) personalizables con emojis o iconos **Material Symbols**, y rango de precios (`€` a `€€€€` o `???` para no dejar sitios fuera).

* **🔍 Explorador Principal y Búsqueda Universal (Diseño Stitch UI/UX):**
  * **Barra de búsqueda unificada, Guía Rápida (`?`) y Paleta de Comandos (`Ctrl+K` / `⌘+K`)**: Campo de búsqueda redondeado con acceso rápido `⌘K` navegable por teclado, botón **`?` «¿Cómo funciona?»** con guía visual de inicio y ayudas contextuales en funciones clave, y píldoras integradas (`🎯 Asistente`, `🎲 Al azar`, `📦 Importar`, `📍 Cerca` y `➕ Añadir`).
  * **Filtros por experiencia segmentados (Fila 1) y Enlaces Compartibles**: Selector de estado personal (`Todos`, `⭐ Favoritos`, `🕒 Quiero ir`, `✅ Ya he ido`, `✨ Por descubrir`), sincronización automática de filtros en la URL con botón **«Compartir vista»**, chip de filtro activo (`✕`) y botón `💾 Guardar`.
  * **Segmentación en dos niveles (Fila 2) y Plan con amigos**: Selectores desplegables de países (+195) y ciudades (búsqueda sin distinguir tildes), rangos de precio explícitos (`< 20 €`, `20-30 €`, `30-40 €`, `> 40 €`), filtro rápido por **nota mínima** (`★ 7+`, `★ 8+`, `★ 9+`), filtro **«Plan con amigos»** (incluyendo sitios *«Nuevo para todo el grupo»*), filtro por **lista / guía** tanto en la barra como en el *Asistente de Decisión*, categorías destacadas con panel desplegable animado `+ Filtros` y estado vacío con chips para quitar filtros individuales.
  * **Tarjetas de locales estilo Stitch, Sedes Múltiples y ordenación «✨ Para ti»**: Avatar temático por categoría, **sucursales agrupadas** en una única ficha con desplegable de direcciones (`📍 N sedes`), selector de sede en *Cómo llegar* y gestión de direcciones desde edición, **categorías, etiquetas `#tag` y ciudad clicables** para filtrar al instante, dirección con pin y **copiado rápido**, badge de precio con **escala cromática progresiva** (`< 20 €` a `> 40 €`), borde izquierdo según estado (**Visitado**, **Pendiente**, **Cerrado**, **Por descubrir**), **tiempo estimado andando y en coche (`🚶 / 🚗`)** junto a la distancia, insignia **«⚠️ Cerrado perm.»**, pulso social del grupo (`🕒`, `✅`, `★`) y nota media comunitaria visible también en modos densos, **ordenación «✨ Para ti»**, **enlace de ficha pública (`/p/[id]`)** sin exponer datos privados, desplegables separados para *Cómo llegar*, *Compartir* y menú por secciones `⋮`, y hover sincronizado tarjeta ↔ mapa.
  * **Paginación moderna, Modos de Vista (`Lista` / `Grid` + `Compacta`), Catálogo Ancho y Skeletons**: Controles combinables en barra superior fija (*sticky*) en escritorio y en el panel móvil con **micro-barra de progreso de exploración**, cuadrícula real de **2 columnas en móvil** y hasta **4 columnas** en escritorio al usar **Ocultar mapa**, selector desde **5 elementos por página** y **filtros guardados** accesibles también en móvil, memoria local de vista y paginación en explorador y administración, recuento flotante en mapa, transiciones suaves tipo *skeleton* y modo **«Deslizar lista»** activado por defecto en móvil.

* **🗺️ Mapa interactivo Leaflet:**
  * Teselas gratuitas de OpenStreetMap y Satélite Esri (sin API keys ni cuotas), **capa Oscura automática** sincronizada con el tema claro/oscuro de la app, **tooltips con el nombre** al pasar el ratón por las chinchetas, selector de capa, **«🔍 Buscar en esta zona»**, **«🎯 Fijar punto»** por radio sin GPS, leyenda y **pantalla completa**.
  * Clustering dinámico de chinchetas y colores según tu estado personal.

* **🌍 Espacios Independientes, Grupos de Amigos, Mapa Personal y Guías:**
  * Despliegue autohospedado bajo servidor propio (Docker), con **registro público abierto** (`/register`) o **modo cerrado por invitación** configurable desde `/admin > Sistema y Auditoría`.
  * **Arquitectura Multi-Espacio 100 % aislada**: Cada usuario dispone de **🏠 Mi Mapa Personal** (privado) y puede crear (desde plantilla vacía, planes base o clonando otro grupo) o unirse a múltiples **🍻 Grupos de amigos** mediante enlaces mágicos (`/groups/join/[token]`) con aprobación opcional del administrador. Cada grupo funciona como su propia app independiente con sus propios sitios, planes, etiquetas, listas, **panel de administración de grupo (`/group-admin`)** con **cesión de propiedad y salida segura del grupo**, reasignación de autoría y cuenta fantasma **`👻 @usuario_eliminado`**, copia/movimiento masivo de sitios entre espacios con detección de duplicados y **Deshacer**, **Papelera (30 días)** y pestaña **Salud de datos**. Además, dispone de vista combinada **🌍 Todos mis sitios** y buscador rápido de grupos en la cabecera.
  * **Listas / Guías personales compartibles, Explorar listas públicas (`/explore`), Modo Viaje por días y Autolistas**: Agrupa locales en colecciones temáticas (viajes, rutas de tapas, planes especiales) **añadiendo de golpe todos los resultados de un filtro («A lista»), duplicando listas existentes, filtrando el mapa directamente por cualquier lista (con línea de recorrido `Polyline`), descargando PDF o un calendario completo de viaje (`.ics`) de todas las jornadas, ordenando las paradas automáticamente por cercanía (`Ordenar por cercanía`), abriendo rutas en Google Maps completas o por jornada desde *Mis listas*, asignando días de viaje (`Día 1`, `Día 2`…) y notas por parada o activando listas ⚡ autoalimentadas por reglas**, y activa un **enlace público de solo lectura** (`/guide/[slug]`) con mapa interactivo, línea de recorrido, **checklist de paradas hechas**, **itinerario agrupado por días**, votos **▲ Up** y exportación PDF/`.ics` sin registro. Cuando el administrador lo activa en `/admin > Sistema y Auditoría`, toda la comunidad puede descubrir listas públicas en **`/explore`** ordenadas por **🔥 En tendencia**, **🕒 Recientes** o **🏆 Top votadas** con filtro temporal (**Hoy**, **Esta semana**, **Este mes**, **Este año**, **Siempre**), votarlas con **▲ Up** e **importar cualquier lista completa o restaurante concreto** directamente a tu grupo o Mapa Personal.
  * **Votaciones en vivo (`🗳️`), Calendario (`.ics`) y Actividad del grupo (`🔔`)**: Crea encuestas «¿Dónde vamos hoy?» dentro de tus grupos compartidos (con enlace directo cross-espacio y envío al WhatsApp del grupo), descarga eventos **`.ics` para Apple/Google Calendar** desde tarjetas, encuestas o *🎲 Al azar* (que también incluye **Torneo 1 vs 1** y **Plan completo encadenado**), busca locales cercanos alrededor de cualquier restaurante (`Ver sitios cerca de este`) con **ETA andando/coche**, abre destinos en **Waze** y consulta el feed cronológico del grupo desde la cabecera.
  * Notas personales privadas y comentarios colaborativos en cada ficha de establecimiento. Los autores y administradores del grupo gestionan sus sitios.

* **📊 Estadísticas Personales, Pasaporte, «Wrapped» Anual y Panel Admin Escalable (`/admin`):**
  * Panel de estadísticas personales (`📊 Stats`) con **filtro por espacio**, barra de **progreso de exploración** (*Por descubrir* / `% visitado`), desglose colapsable **Mis grupos**, pestaña **Pasaporte y Ranking del grupo** (países/ciudades conquistadas y premios amistosos del grupo), más resumen anual interactivo **«Wrapped»** por año enfocado en sitios probados, favoritos guardados, aportaciones y reseñas.
  * **Panel de Superadministración en 5 secciones (`/admin`)** con navegación lateral estilo Stitch: **Resumen** (KPIs + Top grupos), **Grupos** (directorio paginado con acceso a `/group-admin`), **Usuarios** (modal *«Grupos y roles»*, leyenda de permisos, baja segura con reasignación e invitaciones de plataforma), **Sitios** (moderación global, copia/movimiento masivo, **Salud de datos** con agrupación/fusión múltiple de varias sedes y opción persistente **Omitir / Restaurar**, y **Papelera**) y **Sistema y Auditoría** (cupos de API, backups integrales, **generador demo multigrupo + demo con reinicio automático programable protegida por PIN o `.env`** y auditoría).

* **⚖️ Comparador, WhatsApp, Filtros Guardados e Importación / Exportación:**
  * Comparador de establecimientos lado a lado (`⚖️`) para hasta 3 sitios con botones directos para **enviar opciones a WhatsApp**, copiar resumen en texto o **crear una votación** en el grupo.
  * Filtros guardados (`💾`) con etiqueta explícita, ordenación multicriterio, acciones rápidas centradas y taxonomías con buscador en vivo y carga progresiva «Mostrar más».
  * Exportación en **PDF nativo (imprimible A4), JSON, CSV, GeoJSON, KML y GPX** e importación desde **JSON, GeoJSON, Google Takeout (CSV/GeoJSON en español o inglés), KML, GPX, CSV y pegado rápido de múltiples enlaces Google Maps / `share.google` / Apple Maps / coordenadas** con deduplicación automática, vista previa y plantillas de ejemplo descargables por formato.
  * Copia de seguridad (backup) en lote de sitios seleccionados desde la tabla de administración.

* **🌐 Sistema Multi-idioma (i18n):**
  * Soporte completo para múltiples idiomas (Español 🇪🇸 / English 🇬🇧) con arquitectura extensible por JSON y CSV.
  * Desplegable de idioma personalizado y escalable (con buscador automático a partir de 6 idiomas) integrado en cabecera, perfil y panel admin, además de scripts CLI (`npm run i18n:export`, `npm run i18n:import`, `npm run i18n:check`).

* **📱 Experiencia Móvil (PWA), Caché Offline Integral y Modo Oscuro / Claro:**
  * Rediseño visual de alta gama con tipografía **Plus Jakarta Sans**, selector dual segmentado de tema, barra de estado del móvil sincronizada automáticamente con el modo claro/oscuro, franja de estado PWA y tarjetas con avatares de iniciales gastronómicas.
  * Interfaz móvil nativa estilo Stitch con buscador píldora + botón `Lista / Mapa`, chips horizontales rápidos, **Bottom Sheet** deslizable bajo el mapa («Lugares Destacados»), todos los modales adaptados como **bottom-sheets con cierre deslizable hacia abajo (swipe-to-close)**, menú móvil sin pérdida de scroll, prevención de auto-zoom en campos de texto y **barra de navegación inferior fija** (`Explorar`, `Añadir`, `Estadísticas`, `Menú`).
  * Botones de acciones rápidas (`🎯 Asistente`, `🎲 Al azar`, `📦 Importar / Exportar`, `📍 Cerca de mí`) justificados al 100% en cuadrícula adaptable para aprovechar todo el espacio útil en pantalla.
  * Botón flotante discreto «Subir arriba» adaptado sobre la barra inferior móvil con estética *glassmorphism* que aparece al hacer scroll en la página o en la lista.
  * Optimizada para móviles y escritorio con caché local de datos para consulta rápida sin cobertura.
  * Selector interactivo de Modo Claro y Modo Oscuro (☀️ / 🌙) persistente en `localStorage`, sin parpadeo (FOUC) y con sincronización de color en la barra superior del navegador móvil.

* **🛡️ Seguridad, Auditoría y Copias de Seguridad:**
  * Rate limiting en memoria con expiración independiente por bucket y tope de entradas, además de validación estricta de permisos por espacio y rangos/longitudes en todas las acciones.
  * Cabeceras de seguridad estrictas (CSP, X-Frame-Options, HSTS automático en producción bajo HTTPS) y sanitización anti-XSS en popups y pines de Leaflet.
  * Descarga y restauración completa de copias de seguridad íntegras de la base de datos en JSON (límite de 25 MB) desde el panel de administración (conservando la sesión activa).
  * Imágenes Docker multi-arquitectura (`linux/amd64` y `linux/arm64`) publicadas en cada release.

* **📚 Documentación Integrada (`/docs`) y Landing Pública (`/landing`):**
  * Visor oficial de documentación y changelog integrado en la propia aplicación al estilo TVSPY, servido directamente desde los ficheros locales de la instancia en Español 🇪🇸 / Inglés 🇬🇧.
  * **Landing estática en `/landing`**: Página de presentación responsive con mini-explorador interactivo, guía de despliegue en Docker y visor de documentación propio (`/landing/docs.html`) para Docs, README y Changelog.
  * **Aviso automático de actualizaciones**: Comprueba GitHub Releases en segundo plano y muestra una píldora interactiva en la cabecera cuando hay una nueva versión disponible, además de botón de comprobación manual en `/admin > Configuración`.

* **📱 App Android Dual (Modo Local Offline y Servidor Propio):**
  * Disponible en **[Google Play](https://play.google.com/store/apps/details?id=com.alebupal.gastromap)** con pantalla inicial para elegir entre **Modo Local** o **Conectar a mi servidor** y cambio rápido desde el menú o `/login` (solo dentro de la app Android).
  * **Modo Local 100 % offline**: Usa tu Mapa Personal completo en el móvil (mapa interactivo, filtros, platos «Qué pedir», listas con ejemplos, ruleta, perfil local recordado sin contraseña y panel **Administrar** con gestión de sitios, fusión de categorías/etiquetas y backups guardados en `Descargas/GastroMap/`) sin cuenta ni servidor.
  * **Conexión a tu servidor**: Cambia en cualquier momento a tu instancia propia (verificada automáticamente en `/api/health`) para disfrutar de grupos, votaciones/encuestas y guías públicas (los anuncios se ocultan automáticamente).

* **🔗 Compartir Listas sin Servidor (`view.html`, Story PNG y `.gastromap`):**
  * **Visor web estático (`https://gastromap.duckdns.org/view`)**: Abre listas compartidas con mapa interactivo (sin líneas que unan puntos), **categorías y `#tags`** en el navegador mediante enlace directo comprimido (`#hash`) o archivo JSON externo (`?src=`), con botón para importar directo en la app (`gastromap://import`).
  * **Imagen formato Story (`1080×1920`) y PDF editorial**: Genera tarjetas verticales listas para Instagram Stories / WhatsApp (3 temas + QR opcional) o catálogos PDF rediseñados en español e inglés.
  * **Archivo `.gastromap`**: Exporta e importa listas completas en formato estándar portable desde Mis listas y guías públicas.

* **🛠️ Panel de Administración y Limpieza:**
  * Gestión completa de usuarios: alta directa manual, edición exhaustiva de perfiles (nombre, @username, email, rol, estado), restablecimiento instantáneo de contraseñas y modo **«Entrar como usuario»** (con alerta superior y retorno en un clic al panel admin).
  * Registro integral de invitaciones privadas: listado con estados en tiempo real (Activa 🟢, Usada ✓, Caducada ⏳), copia de enlaces al portapapeles y revocación anticipada antes de caducar.
  * Tabla paginada de gestión global de establecimientos con **detección de posibles duplicados y botón directo de fusión en *Salud de datos***, eliminación masiva y **registro de auditoría** de acciones críticas.
  * Gestión avanzada de taxonomía con bloques independientes para Categorías y Etiquetas, borrado masivo y botón «🧹 Eliminar vacías» con confirmación.
  * Integridad referencial con borrado en cascada: al eliminar un usuario o local se purgan de forma atómica todos sus comentarios, visitas, reseñas y referencias sin dejar registros huérfanos.

---

## 🚀 Despliegue Rápido con Docker Compose

La forma más sencilla de ejecutar GastroMap en tu servidor es usando Docker Compose:

```yaml
services:
  db:
    image: postgis/postgis:16-3.4-alpine
    container_name: gastromap_db
    restart: unless-stopped
    environment:
      POSTGRES_DB: gastromap
      POSTGRES_USER: gastromap
      POSTGRES_PASSWORD: tu_contraseña_segura_aqui
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U gastromap -d gastromap"]
      interval: 5s
      timeout: 5s
      retries: 5

  app:
    image: alebupal/gastromap:latest
    container_name: gastromap_app
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      NODE_ENV: production
      DATABASE_URL: postgres://gastromap:tu_contraseña_segura_aqui@db:5432/gastromap
      SESSION_SECRET: cambia_este_secreto_por_uno_aleatorio_largo
      PORT: 3000
    depends_on:
      db:
        condition: service_healthy

volumes:
  pgdata:
```

Inicia los contenedores con:
```bash
docker compose up -d
```

### 🌐 Dominios y Recuperación de Emergencia en Docker
- **Separación de dominios (opcional)**: Configura `NEXT_PUBLIC_LANDING_URL=https://gastromap.duckdns.org`, `NEXT_PUBLIC_APP_URL=https://demo.gastromap.duckdns.org` y `SERVER_ACTION_ALLOWED_ORIGINS` para servir la landing (`landing/`) en el dominio raíz y la aplicación (`/login`) en el subdominio de demo o instancia privada.
- **Recuperar contraseña de Superadmin desde Docker**: Si pierdes el acceso administrativo, puedes restablecer la contraseña al instante ejecutando:
  ```bash
  docker compose exec app node scripts/reset-admin-password.mjs --list
  docker compose exec app node scripts/reset-admin-password.mjs --password "TuNuevaClaveSegura"
  docker compose exec app node scripts/reset-admin-password.mjs --unlock-demo
  ```
- **Demo pública blindada en Docker**: Para evitar que visitantes autenticados como `admin / admin` desactiven la autodestrucción demo o sobrescriban la instancia, añade `DEMO_AUTO_RESET_ENABLED=true`, `DEMO_AUTO_RESET_LOCKED=true`, `DEMO_AUTO_RESET_INTERVAL_MINUTES=60` y `DEMO_AUTO_RESET_SCOPE=full_instance` (o establece un PIN maestro en `/admin > Datos Demo`).

---

## 🛠️ Tecnologías Empleadas

* **Frontend & Backend:** [Next.js 16](https://nextjs.org/) (App Router, Server Actions, TypeScript)
* **Base de Datos:** [PostgreSQL 16](https://www.postgresql.org/) con extensión geoespacial [PostGIS 3.4](https://postgis.net/)
* **ORM:** [Drizzle ORM](https://orm.drizzle.team/) + Drizzle Kit para migraciones controladas
* **Diseño e Interfaz:** [Tailwind CSS](https://tailwindcss.com/) + componentes mobile-first
* **Cartografía:** [Leaflet](https://leafletjs.com/) + OpenStreetMap
* **CI/CD:** GitHub Actions con compilación multi-arquitectura (`linux/amd64`, `linux/arm64`) para Docker Hub

---

## 🤝 Cómo Colaborar (Guía paso a paso para Humanos y Asistentes de IA)

¡Cualquier contribución es bienvenida! Esta guía está redactada con suficiente detalle y precisión técnica para que **cualquier persona pueda pasarla como instrucción a una IA (Cursor, Claude Code, Copilot, ChatGPT, etc.) y que el asistente realice todo el proceso de forma autónoma y correcta**.

### 🤖 Contexto Rápido para Agentes de IA
* **Arquitectura:** Monolito full-stack con Next.js 16 (App Router, TypeScript estricto, Server Actions y Server Components).
* **Base de Datos:** PostgreSQL 16 con PostGIS gestionado mediante Drizzle ORM (`src/db/schema.ts`).
* **Estilos:** Tailwind CSS con diseño mobile-first y componentes accesibles.
* **Autenticación y Seguridad:** Sesiones en base de datos (`sessions`) con cookies `HttpOnly` (`Secure` automático tras HTTPS), contraseñas con Argon2id, protección anti-SSRF en enlaces Maps y cifrado AES-256-GCM para claves API.

---

### 📋 Flujo de Trabajo para Crear una Contribución

#### 1. Clonar el repositorio y crear una rama
Haz un fork del repositorio en GitHub y clónalo en tu equipo:
```bash
git clone https://github.com/TU_USUARIO/GastroMap.git
cd GastroMap
```
Crea una rama descriptiva para tu cambio:
```bash
# Para una nueva funcionalidad:
git checkout -b feature/nombre-de-la-mejora

# Para corregir un error:
git checkout -b fix/descripcion-del-error
```

#### 2. Levantar el entorno local (en 1 solo comando)
Instala las dependencias y arranca el entorno de desarrollo:
```bash
npm install
npm run dev
```
*(Este comando levanta automáticamente la base de datos PostGIS en Docker y arranca Next.js en `http://localhost:3000`)*.

#### 3. Reglas de Código y Contribución
* **Tipado estricto:** Todo el código nuevo debe estar en TypeScript con tipos explícitos. No usar `any` sin justificación.
* **Idiomas (i18n):** Todo texto visible nuevo debe añadirse en `src/locales/es.json` y `src/locales/en.json`, y sincronizarse ejecutando `node scripts/i18n-csv.mjs export`.
* **Paridad dual (Web ↔ Android):** Si cambias un contrato de Server Action, una validación o un modal compartido, actualiza también su equivalente en `android-app/` (`src/shims/actions/*` y `src/local/*`) y comprueba que compila `cd android-app && npm run build`.
* **Cambios en base de datos:** Si modificas `src/db/schema.ts`, genera la migración correspondiente ejecutando:
  ```bash
  npm run db:generate
  npm run db:migrate
  ```
* **Documentación actualizada:** Ante novedades o cambios funcionales, actualiza `CHANGELOG_ES.MD` / `CHANGELOG.MD` (divididos en **Web / Servidor (Docker)** y **App Android**), `README_ES.MD` / `README.MD` y `DOCUMENTACION.MD` / `DOCUMENTATION.MD`.
* **Seguridad y secretos:** Nunca subas archivos `.env`, `.env.android`, keystores (`*.jks`, `*.keystore`), binarios (`*.apk`, `*.aab`) ni documentación privada. Evita `Math.random()`, `eval()`, `sql.raw()` o HTML sin sanitizar.
* **Formato de Commits (Conventional Commits):**
  * `feat: ...` para nuevas funcionalidades.
  * `fix: ...` para corrección de fallos.
  * `docs: ...` para cambios de documentación.
  * `refactor: ...` para refactorizaciones sin cambio de comportamiento.
  * `style: ...` para ajustes de interfaz o Tailwind.

#### 4. Verificación obligatoria antes de enviar la PR
Antes de hacer commit y push, ejecuta la batería completa de comprobaciones (i18n, seguridad estática, TypeScript, ESLint y tests):
```bash
npm run preflight
npm run build
```
*(Si has tocado UI o lógica compartida con Android, verifica también `cd android-app && npm run build`)*.

---

### 📱 Compilar el APK / AAB de Android

Si quieres generar tu propia APK de GastroMap desde `android-app/`:

```bash
# 1. Instalar dependencias en la raíz y en android-app/
npm ci
cd android-app
npm ci

# 2. Compilar el bundle web/móvil (genera www/)
npm run build

# 3. Generar y sincronizar el proyecto nativo Capacitor
npx cap add android
npx cap sync android

# 4. Aplicar iconos, MainActivity, deep links, SDK 36 y versión (version.json)
node scripts/patch-android.mjs

# 5. Compilar APK instalable de depuración (sin keystore)
cd android
./gradlew assembleDebug --no-daemon
# Salida: android/app/build/outputs/apk/debug/app-debug.apk
```

* **Generar AAB firmado para Google Play:** desde `android-app/`, ejecuta `bash scripts/build-aab.sh` (requiere tu `.env.android` y keystore local).
* **Compilación automática en GitHub Actions:** el workflow `.github/workflows/android-apk.yml` genera la APK en cada tag de release (firmada si están configurados los secrets `ANDROID_KEYSTORE_*`, o `debug` en caso contrario).

---

### 🚀 Cómo abrir la Pull Request (Plantilla Oficial)

1. Sube tu rama a tu repositorio de GitHub:
   ```bash
   git push -u origin feature/nombre-de-la-mejora
   ```
2. Entra en tu repositorio en GitHub y pulsa en **Compare & pull request**.
3. Rellena la descripción siguiendo esta plantilla exacta:

```markdown
### 📝 Descripción del cambio
Explicación clara y concisa de lo que añade o soluciona esta Pull Request.

### 🎯 Motivación y Contexto
¿Por qué es necesario este cambio? ¿Qué problema resuelve o qué caso de uso cubre?

### 🧪 ¿Cómo se ha probado?
- [ ] `npm run preflight` pasa sin errores (i18n, seguridad, tsc, eslint y tests).
- [ ] Compilación verificada con `npm run build` (y `cd android-app && npm run build` si aplica).
- [ ] Probado en entorno local (`http://localhost:3000`) y vista móvil / responsive.
- [ ] Textos añadidos en `es.json` + `en.json` y sincronizados en `translations.csv`.
- [ ] Migraciones de Drizzle generadas y aplicadas (si aplica cambios de BD).
- [ ] Documentación y `CHANGELOG*.MD` actualizados (separando Web/Servidor y App Android).

### 📸 Capturas de pantalla o logs (opcional)
*(Añadir si hay cambios visuales en la interfaz)*
```

---

## ☕ Apoya el Proyecto

Si GastroMap te resulta útil para descubrir y organizar tus sitios gastronómicos favoritos, considera apoyar su desarrollo continuo:

- ☕ **Donar con PayPal**: [paypal.me/alebupal](https://www.paypal.me/alebupal)
- ⭐ **Dar una estrella** al repositorio en GitHub.
- 🐳 **Valorar la imagen** en Docker Hub: [alebupal/gastromap](https://hub.docker.com/r/alebupal/gastromap/)

### ❤️ Patrocinadores y Supporters

Gracias a quienes hacen posible seguir mejorando GastroMap:

- **manueltomu** *(Primer sponsor)* ❤️

Consulta la lista completa y cómo aparecer en [SPONSORS_ES.MD](SPONSORS_ES.MD) o en [gastromap.duckdns.org/docs.html?tab=sponsors](https://gastromap.duckdns.org/docs.html?tab=sponsors).

---

## 📄 Documentación y gobernanza

- [PRIVACY_ES.md](PRIVACY_ES.md) — Privacidad y tabla de conexiones salientes ([EN](PRIVACY.md))
- [SECURITY_ES.md](SECURITY_ES.md) — Política de seguridad y reporte privado ([EN](SECURITY.md))
- [CONTRIBUTING_ES.md](CONTRIBUTING_ES.md) — Cómo contribuir y tabla de licencias ([EN](CONTRIBUTING.md))
- [SELF_HOSTING_ES.md](SELF_HOSTING_ES.md) — Ejemplos de Caddy, Traefik, NPM y backups `pg_dump` ([EN](SELF_HOSTING.md))

## 📄 Licencia

Este proyecto (servidor web, Docker y landing) está bajo la Licencia GNU GPL v3.0. Consulta el archivo [LICENSE](LICENSE) para más detalles.

> La carpeta [android-app/](android-app/) y los binarios oficiales distribuidos para Google Play se rigen por su propia licencia propietaria en [android-app/LICENSE](android-app/LICENSE).
