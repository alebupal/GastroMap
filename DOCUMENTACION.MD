# Guía y Documentación de GastroMap 🍽️

Bienvenido a la guía oficial de usuario, administración y arquitectura de **GastroMap**, la plataforma colaborativa y privada para guardar, explorar, decidir y compartir recomendaciones gastronómicas con amigos y familia.

---

## 📋 Índice
1. [Requisitos Previos](#1-requisitos-previos)
2. [Despliegue Rápido con Docker](#2-despliegue-rápido-con-docker)
3. [Configuración Inicial y Primer Administrador](#3-configuración-inicial-y-primer-administrador)
4. [Módulos y Funcionalidades](#4-módulos-y-funcionalidades)
5. [Grupos Privados e Invitaciones](#5-grupos-privados-e-invitaciones)
6. [Mapa Interactivo y Geolocalización (PostGIS)](#6-mapa-interactivo-y-geolocalización-postgis)
7. [Importación, Exportación y Copias de Seguridad](#7-importación-exportación-y-copias-de-seguridad)
8. [Internacionalización y Multi-idioma (i18n)](#8-internacionalización-y-multi-idioma-i18n)
9. [Seguridad y Control de Acceso](#9-seguridad-y-control-de-acceso)
10. [Arquitectura Técnica y Escalabilidad](#10-arquitectura-técnica-y-escalabilidad)
11. [Preguntas Frecuentes (FAQ)](#11-preguntas-frecuentes-faq)

---

## 1. Requisitos Previos

- Un servidor, mini-PC, NAS o VPS con **Docker Engine** (24+) y **Docker Compose**.
- 512 MB de memoria RAM libre mínima (1 GB recomendado).
- Puertos disponibles en el host:
  - `3000` (o el puerto externo que elijas en el compose, ej. `3007:3000`).
- Opcional: Un proxy inverso como **Nginx Proxy Manager**, **Traefik** o **Caddy** para SSL/HTTPS automático y acceso con dominio DuckDNS / personalizado.

---

## 2. Despliegue Rápido con Docker

La forma recomendada de desplegar GastroMap en producción es mediante `docker-compose.yml`:

```yaml
services:
  db:
    image: postgis/postgis:16-3.4-alpine
    container_name: gastromap_db
    restart: unless-stopped
    environment:
      POSTGRES_DB: ${POSTGRES_DB:-gastromap}
      POSTGRES_USER: ${POSTGRES_USER:-gastromap}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-gastromap_secret}
    volumes:
      - ./data/pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER:-gastromap} -d ${POSTGRES_DB:-gastromap}"]
      interval: 5s
      timeout: 5s
      retries: 5

  app:
    image: alebupal/gastromap:latest
    container_name: gastromap_app
    restart: unless-stopped
    ports:
      - "3007:3000"
    environment:
      NODE_ENV: production
      DATABASE_URL: postgres://${POSTGRES_USER:-gastromap}:${POSTGRES_PASSWORD:-gastromap_secret}@db:5432/${POSTGRES_DB:-gastromap}
      SESSION_SECRET: ${SESSION_SECRET:-tu_secreto_aleatorio_muy_largo_de_minimo_32_caracteres}
      PORT: 3000
    depends_on:
      db:
        condition: service_healthy
```

Inicia los contenedores en segundo plano:
```bash
docker compose up -d
```

Accede desde tu navegador a `http://IP_DE_TU_SERVIDOR:3007` o a través de tu proxy con HTTPS.

> **¿Prefieres desplegar sin servidor propio?** Consulta [docs/ONE_CLICK_DEPLOY.md](docs/ONE_CLICK_DEPLOY.md) para levantar GastroMap en plataformas PaaS (Zeabur o Render usando `render.yaml`) junto a PostgreSQL + PostGIS.

---

## 3. Configuración Inicial y Primer Administrador

Al acceder por primera vez a una instancia limpia:

1. La aplicación detecta automáticamente que la base de datos no tiene usuarios y te redirige a `/setup`.
2. Define las credenciales del **Administrador Principal**:
   - Nombre completo.
   - Nombre de usuario (`@usuario`).
   - Correo electrónico.
   - Contraseña segura (hasheada internamente con **Argon2id**).
3. Una vez completado el asistente, por defecto queda habilitado el **Registro Público Abierto (`/register`)**, de modo que cualquier persona puede crearse una cuenta con su propio **Mapa Personal** y crear o unirse a grupos de amigos. Si prefieres una instancia cerrada, desde `/admin > Configuración > Modo de Registro` puedes cambiar en cualquier momento a **Solo por Invitación**.

---

## 4. Módulos y Funcionalidades

### 🍽️ Explorador Gastronómico (Vista Principal - Diseño Stitch UI/UX)
- **Barra de Búsqueda, Paleta de Comandos (`Ctrl+K` / `⌘+K`) y Acciones Rápidas**: Campo de búsqueda en vivo con botón `⌘K` para abrir la paleta flotante navegable con teclado (`↑`/`↓`, `Enter`, `Esc`), botón de borrado rápido y píldoras de acción integradas en línea (`🎯 Asistente`, `🎲 Al azar`, `📦 Importar`, `📍 Cerca` y botón destacado `➕ Añadir`).
- **Selector de Experiencia Segmentado (Fila 1) y Vistas Compartibles**:
  - `🌐 Todos`: Catálogo global visible según tus permisos.
  - `⭐ Favoritos`: Sitios marcados con estrella para acceso rápido.
  - `🕒 Quiero ir`: Establecimientos pendientes en tu lista de deseos.
  - `✅ Ya he ido`: Locales que ya has visitado.
  - `✨ Por descubrir`: Locales del catálogo que aún no has visitado. (Tanto *Por descubrir* como *Ya he ido* pueden combinarse simultáneamente con *⭐ Favoritos* y *🕒 Quiero ir* en escritorio, móvil y el Asistente).
  - Chip de filtro activo con eliminación directa (`✕`), botón **«Compartir vista»** (copia la URL sincronizada con los filtros activos `q`, `city`, `country`, `price`, `exp`, `occ`, `tag`) y botón `💾 Guardar`.
- **Modo Offline con Cola de Escritura y Sincronización Automática**:
  - Si pierdes la cobertura mientras usas la app, puedes seguir marcando favoritos, cambiando estados personales (`Quiero ir` / `Ya he ido`) y guardando tu nota o puntuación privada.
  - Los cambios se guardan en una cola local persistente (`IndexedDB`), se muestra un banner discreto con el contador pendiente y todo se sincroniza automáticamente en orden al volver a estar en línea (o manualmente con `Sincronizar ahora`).
- **Filtros de Segmentación y Taxonomías (Fila 2)**:
  - `Países (+195)` y `Ciudades`: Selectores desplegables con buscador integrado.
  - `Rangos de Precio Numéricos`: Botones píldora para rangos explícitos (`< 20 €`, `20-30 €`, `30-40 €`, `> 40 €`).
  - `Nota mínima`: Filtro rápido (`★ 7+`, `★ 8+`, `★ 9+`) dentro del panel animado `+ Filtros`, junto a ocasiones y etiquetas gastronómicas (8 planes por defecto personalizables con emojis o iconos **Material Symbols** desde `/admin > Taxonomía`).
  - `Plan con amigos`: Selecciona con qué usuarios vas a salir (en `+ Filtros` o en el Asistente/Filtros móvil) y elige entre 11 modos con descripción dinámica (*Pendiente o por descubrir*, *Todos quieren ir*, *Alguno quiere ir sin probar*, *Alguno quiere ir aunque otro ya fue*, *Favorito de alguno*, *Favorito de todos*, *Favorito de alguno, nuevo para otros*, *Bien valorado por alguno (8+)*, *Probado por alguno, nuevo para otros*, *Visitado por todos* o *Añadidos por el grupo*). Combina a la perfección con **🎲 Al azar** y el mapa.
  - `Filtros guardados («Mis filtros»)`: Guarda cualquier combinación activa (países, ciudades, municipios, ocasiones, etiquetas, precios, nota mínima, experiencia, plan con amigos, espacios, cerrados, radio y ordenación) para reaplicarla con un solo clic desde escritorio o móvil.
  - `⏰ Para ahora` y `💎 Joyas del grupo`: Accesos rápidos para filtrar según la hora del día (desayuno, aperitivo, comida, cena o copas) o descubrir al instante locales valorados con 8+ por otros miembros que aún no has visitado.
  - **Estado vacío accionable**: Si una combinación de filtros no devuelve resultados, aparecen chips clicables para retirar un filtro individual sin reiniciar toda la búsqueda.
- **Tarjetas de Locales Estilo Stitch**:
  - Avatar con iniciales del establecimiento, dirección con pin y **botón de copiar dirección en un toque**, badge de rango de precios esmeralda y botón de favorito interactivo (`favorite`).
  - **Sedes agrupadas y localización por sucursal**: Cuando un restaurante agrupa varias direcciones (`📍 N sedes`), al pulsar **Mapa** puedes seleccionar exactamente qué sede centrar en Leaflet o elegir **«Ver todas las sedes»** para encuadrarlas todas simultáneamente.
  - Botones horizontales de colección rápida (`Pendiente`, `Ya he ido`, `Mi nota`) con micro-interacciones táctiles y **recordatorio suave post-visita («¿Qué tal estuvo...?»)** para puntuar del `1` al `10`, anotar una frase breve en un toque u **omitir todos** los avisos pendientes de golpe cuando marques sitios como visitados sin valoración.
  - Pie de tarjeta con autor (con distintivo `👻 @usuario_eliminado` para aportaciones conservadas de cuentas borradas) y botones de acción completos (`Comentarios`, `Comparar`, `Mapa`, `Google Maps`, **compartir por WhatsApp/Instagram, copiar texto o generar un enlace de ficha pública `/p/[id]` con tarjeta Open Graph sin exponer notas privadas ni comentarios**, `Editar`, `Eliminar`).
- **Ordenación «✨ Para ti (Tus gustos)»**:
  - Además de ordenar por fecha, puntuación, precio o distancia, la opción **Para ti** analiza tus favoritos, mejor valorados y visitados (planes, etiquetas, rango de precio y ciudad) para priorizar sitios afines —especialmente los que aún no has probado— y muestra un banner con los gustos detectados.
- **Mapa Interactivo Sincronizado**:
  - Insignia flotante superior derecha con recuento local en tiempo real y pulso radar en el pin seleccionado.
  - Modo **«Deslizar lista»** activado por defecto en móvil para hacer scroll sin quedar atrapado dentro del mapa.
  - Botón **«🔍 Buscar en esta zona»** sobre el mapa al mover o hacer zoom para filtrar la lista únicamente por el área visible.
  - **Herramientas del mapa**: Selector de capas (**Callejero** y **Satélite**), **«Fijar punto»** en el mapa para buscar por radio sin estar allí (con acceso directo **«Añadir sitio aquí»** para abrir `/new` con las coordenadas pre-rellenadas), botones **«Encajar todos»** / **«Mi ubicación»**, leyenda de colores y **Pantalla completa**.
- **Micro-interacciones, View Transitions y Paginación Moderna**:
  - Transición suave de tema Claro/Oscuro vía **View Transitions API**, píldora deslizante en selectores segmentados, contadores animados en KPIs, barras crecientes, skeletons *shimmer* y botones de paginación circulares con selectores desplegables personalizados (`CustomSelect`). Todo respetando `prefers-reduced-motion`.
- **Ayuda Contextual y Guía Rápida («❓ ¿Cómo funciona?»)**:
  - Botón `?` en la cabecera (y en el menú móvil) que abre un resumen visual en 4 tarjetas sobre **Espacios**, **Decidir dónde ir**, **Herramientas del mapa** y **Listas / Guías**.
  - Tooltips interactivos (`?`) en funciones clave (*«✨ Para ti»*, *«Plan con amigos»* y *Mis listas*), estado vacío guiado cuando un espacio no tiene sitios y truco para compartir desde Google Maps en `/new`.

### 📱 Experiencia Móvil Optimizada (Diseño Stitch)
- **Cabecera Compacta, Barra Inferior Fija (`MobileBottomNav`) y Barra de Estado Dinámica**: Navegación con el pulgar (`Explorar`, `Añadir`, `Estadísticas`, `Menú`), lupa rápida en la vista principal para abrir la paleta de comandos, menú móvil anclado sobre la barra inferior sin perder el scroll, prevención de auto-zoom táctil en formularios y **color de la barra de estado del móvil (`theme-color`) sincronizado automáticamente** con el tema claro u oscuro activo.
- **Mapa + Bottom Sheet Superpuesto y Modales Deslizables**: Buscador píldora con icono de filtros y conmutador naranja `Lista / Mapa`, tira horizontal de **filtros guardados** y chips con contadores, panel redondeado integrado bajo el mapa y **todos los modales presentados como bottom-sheets con tirador superior y gesto de arrastre hacia abajo (swipe-to-close)**.
- **Tarjeta Flotante Inferior y Salto Sincronizado**: Al pulsar cualquier chincheta en el mapa móvil, se despliega una tarjeta resumen inferior (*Bottom Card*) sin duplicar popups superpuestos, con nombre, rango de precio, botón de navegación directa en Google Maps (`🗺️ Cómo llegar`) y acceso a la ficha completa. Al pulsar *"Ver ficha completa →"*, la aplicación calcula automáticamente la página de paginación correcta, cambia a la lista y hace un scroll suave y centrado resaltando la tarjeta con un halo dorado.
- **Botón Flotante «Subir Arriba»**: Botón circular sutil con estética *glassmorphism* situado sobre la barra inferior móvil que detecta tanto el desplazamiento general de la página como el del contenedor interno del listado para volver inmediatamente arriba.
- **Paginación Inteligente, Modos de Vista (`Lista` / `Grid` + `Compacta`), Catálogo Ancho y Sincronización con el Mapa**: Alterna al instante desde la barra superior en escritorio o el panel móvil entre **Vista en lista** o **Vista en cuadrícula (`Grid` de 2 columnas en móvil y hasta 4 en escritorio)** con **micro-barra de progreso de exploración**, combina cualquiera de las dos con **Vista compacta** (**Lista compacta** o **Grid compacto**), o usa **Ocultar mapa** en escritorio para expandir el catálogo a todo lo ancho. Cada tarjeta ofrece **categorías, etiquetas `#tag` y ciudad clicables** para filtrar al instante, borde de color según estado, rango de precio codificado por color, avatar por categoría, contador de comentarios/nota media y resaltado en directo del pin al pasar el ratón (junto con **tooltips de nombre** en pines y **capa de mapa oscura sin API key** que sigue automáticamente el tema claro/oscuro). La vista, el estado del mapa y el tamaño de página (`5`, `10`, `20`, `50` o `Todos`) se recuerdan en `localStorage`.

### 🎲 Asistente de Decisión y Elección al Azar
- **🎲 Al azar (Ruleta, Torneo 1 vs 1 y Plan completo)**: Cuando el grupo no se pone de acuerdo, elige entre el modo **Ruleta** clásica, **🥊 Torneo 1 vs 1** (eliminatorias rápidas entre hasta 8 candidatos filtrados) o **🌙 Plan completo** (encadena 2 o 3 planes cercanos entre sí, como *Tapear → Comer → Copas*, con distancias entre paradas, ruta en Maps y envío a WhatsApp), evitando por defecto locales cerrados o con nota inferior a 5.
- **Asistente de Decisión**: Guía paso a paso para definir presupuesto, tipo de plan, país, ciudad, distancia máxima, estado de visita, **filtrar por lista / guía** y filtro rápido **«Nuevo para todo el grupo (nadie ha ido)»** (`?untriedGroup=1`).

### 💬 Comentarios Colaborativos, Valoración y Ficha Enriquecida
- **Comentarios y Nota Privada Unificados**: El modal de comentarios agrupa las reseñas de la comunidad y tu nota privada (solo visible para ti) con pestañas animadas (`Todos`, `Privadas`, `Comunidad`), edición inline de tu nota privada y compositor desplegable optimizado para móvil. Los administradores pueden editar o eliminar cualquier comentario para moderar o corregir erratas (con registro en auditoría).
- **«Qué pedir» (Platos estrella con votos)**: En la cabecera del modal de ficha y como píldora destacada en cada tarjeta (lista y cuadrícula), cualquier miembro puede recomendar platos concretos (*Croquetas de jamón*, *Tarta de queso*...) y darles voto rápido con `👍`. Además, puedes buscar por nombre de plato o filtrar por **«Con platos estrella»** desde *Filtros*.
- **Valoración Privada (`Mi nota`, 1 al 10)**: Modal rápido dedicado para asignar tu puntuación personal del 1 al 10 a cualquier restaurante.
- **Tarjetas con Sedes Múltiples**: Cuando un restaurante agrupa varias sucursales, la tarjeta muestra la insignia desplegable **`📍 N sedes`** para consultar todas sus direcciones, copiarlas o elegir a qué sede ir desde **Cómo llegar**. Desde el modal *Editar sitio* puedes añadir nuevas sedes, eliminarlas o promover cualquiera como dirección principal, y todas aparecen con su propio pin en el mapa.
- **Acciones Rápidas y Menú `⋮`**: Cada tarjeta muestra el **tiempo estimado a pie y en coche** cuando hay distancia activa, botones claros (`Comentarios`, `Comparar`, `Mapa`, desplegable `Cómo llegar` con **Google Maps**, **Apple Maps**, **Waze** y **Copiar coordenadas**, y `Compartir` exclusivo para enviar o copiar por **WhatsApp**, **Instagram**, enlace público y texto) y un menú `⋮` agrupado en secciones (**Organizar**: **Guardar en lista**, **Añadir al calendario `.ics`** y **Copiar / mover a otro espacio…**; **Descubrir**: **Ver sitios cerca de este** en radio de 1 km y **Buscar en Google**; **Gestionar**: `Editar`, **Marcar cerrado perm. / Volver a abrir** y `Eliminar`).
- **Estado «⚠️ Cerrado permanentemente»**: Tanto desde el menú `⋮` de la tarjeta como desde el formulario de edición puedes marcar un restaurante que ha cerrado para siempre. Quedará oculto por defecto del listado, mapa y ruleta «Al azar» para no recomendar sitios cerrados, y podrás mostrarlo puntualmente activando **«Mostrar locales cerrados permanentemente»** en *Filtros* (`?closed=1`).
- **Alta de Sitios (`/new`)**:
  - **Banner de espacio destino**: Muestra arriba *«Se añadirá a…»* con selector rápido (obligatorio si vienes desde *Todos mis sitios*).
  - **Detección e importación / Añadir como dirección adicional**: Si el local ya existe en otro de tus espacios, ofrece importar sus datos básicos; mientras rellenas `/new` o al pulsar Guardar, el detector comprueba coincidencias por enlace, nombre base/franquicia o cercanía (`<= 120 m`) tanto en las fichas principales como en sus sedes adicionales y te permite pulsar **«Añadir como dirección adicional»** para incorporarlo dentro de la ficha existente compartiendo comentarios, notas, estados, etiquetas y listas, o guardarlo aparte.
  - **Validación de enlaces de Google Maps**: Si pegas un enlace que no es de Maps, muestra aviso con opciones **Quitar enlace** (usar solo coordenadas) o **Mantener igualmente** (la tarjeta abrirá Maps usando las coordenadas).
- **Comparador Lado a Lado (`⚖️`) y Envío a WhatsApp**: Compara hasta 3 establecimientos simultáneamente por precio, distancia, valoraciones y notas, y usa los botones **💬 Enviar a WhatsApp**, **Copiar** o **🗳️ Crear votación** en el pie del comparador para proponer las opciones finalistas al grupo al instante.
- **Votaciones en Vivo del Grupo (`🗳️ Votar`) y Actividad Reciente (`🔔`)**:
  - Dentro de tus grupos compartidos o *Todos mis sitios*, pulsa **🗳️ Votar** (con contador de votaciones abiertas) para crear encuestas «¿Dónde vamos hoy?» (2–8 locales, voto simple o múltiple), recibir nada más crearla el acceso destacado para **enviarla al WhatsApp del grupo**, **«🎲 Desempatar al azar»** ante empates, votar en tiempo real, copiar el enlace directo (`/?poll=<id>`, accesible incluso si el destinatario está en otro espacio) o añadir cualquier opción al calendario (`.ics`). También puedes lanzar una votación directamente desde *Filtros* (cuando hay 2–8 candidatos de grupo), desde *Al azar* o desde el *Comparador*.
  - Desde el icono de campana (`🔔`) en la cabecera (con punto indicador de actividad sin leer) o en tu menú de usuario (*Actividad del grupo*) puedes revisar los últimos locales, reseñas y votaciones creadas en tus grupos y saltar directamente a cada ficha o encuesta.
- **Mis Estadísticas (`📊 Stats`), Pasaporte y «Wrapped»**: Consulta tus KPIs, barra de **progreso de exploración** (*Por descubrir* y `% visitado`), la pestaña **🧭 Pasaporte** (países y ciudades conquistadas + **Ranking amistoso del grupo** con premios y tabla comparativa), el ranking **🍽️ Top platos** con los platos estrella más votados del espacio y el resumen anual filtrados por **Todos mis sitios**, **Mapa Personal** o cualquiera de tus **grupos**, junto con el desglose colapsable **Mis grupos**.

### 🔖 Listas / Colecciones Compartibles (Guías Personales)
- **Organización Temática, Carga Masiva y Autolistas**: Desde el menú de usuario (*Mis listas y guías*) o pulsando `⋮ > Guardar en lista` en cualquier establecimiento, puedes crear colecciones temáticas como *«Ruta de tapas por Granada»*, *«Viaje a Tenerife»* o *«Cenas especiales»*. Para viajes o rutas grandes, puedes usar el botón **«A lista»** del explorador para meter de golpe todos los sitios filtrados (y crear la guía pública al vuelo, opcionalmente como **⚡ Autoalimentada** para que cualquier sitio futuro que cumpla ese filtro entre automáticamente), o abrir **«Administrar sitios (Tabla)»** y **«Editar filtros»** dentro de cualquier lista para añadir/quitar varios locales a la vez o ajustar sus reglas dinámicas.
- **Orden de Paradas, Rutas en Maps, Filtro en Mapa, Modo Offline y Exportación Directa**: Expande cualquier lista en *Mis listas y guías* para **filtrar el mapa principal por esa lista** (trazando su línea de recorrido), **prepararla para viajar sin conexión** (descargando en caché local sus fichas y detalles con indicador de progreso), **duplicarla**, **descargar su PDF** directo o exportar todo el **viaje en un único `.ics`**, ver los botones **«Abrir ruta en Maps»** (lista completa o un chip por cada día), reordenar las paradas (`↑`/`↓`), **ordenarlas por cercanía**, o pulsar `📅` en cada parada para asignar una jornada libre y una **nota breve** de viaje.
- **Enlace Público de Solo Lectura (`/guide/[slug]`) y Explorador Público (`/explore`)**: Activa el modo **Pública** en cualquier lista para generar un enlace compartible (con copia rápida, QR, PDF agrupado por días, **Viaje `.ics`** o envío directo a WhatsApp). Su mapa dibuja la **línea de ruta (`Polyline`)** entre paradas e incluye **checklist local de viaje**, conmutador **Itinerario por días / Lista completa**, píldoras por día, botón de voto **▲ Up**, **«Guardar en mi GastroMap»** (para importar la ruta entera) y **«Añadir a mi mapa»** en cada restaurante concreto para elegir si guardarlo en tu Mapa Personal o en un grupo. Además, cuando la instancia tiene suficiente comunidad, el administrador puede activar la pestaña **🧭 Explorar (`/explore`)** en `/admin > Sistema y Auditoría > General y Acceso` para descubrir todas las listas públicas ordenadas por **🔥 En tendencia**, **🕒 Recientes** o **🏆 Top votadas** con filtro temporal (*Hoy*, *Esta semana*, *Este mes*, *Este año*, *Siempre*) e **importarlas con sus locales a tu grupo**.

---

## 5. Espacios Independientes, Grupos de Amigos y Mapa Personal

GastroMap organiza la experiencia en **espacios 100 % aislados**, de forma que cada grupo de amigos funciona como una aplicación propia sin mezclar sitios ni miembros con otros grupos:

- **Conmutador de Espacio en la Cabecera (Workspace Switcher)**:
  - **🏠 Mi Mapa Personal**: Espacio privado exclusivo para ti (`group_id = NULL`). Nadie más puede ver los sitios que guardes aquí.
  - **🍻 Mis Grupos de Amigos**: Espacios colaborativos independientes (con nombre, emoji, descripción y **buscador rápido** en el desplegable cuando perteneces a más de 5 grupos). Al cambiar de grupo, el mapa, los filtros, el selector de amigos, las listas y las categorías/etiquetas cambian automáticamente a los de ese grupo. Al crear un grupo puedes elegir empezar **vacío**, con los **8 planes base** o **clonando la taxonomía** de otro de tus grupos.
  - **🌍 Todos mis sitios**: Vista combinada de solo lectura que reúne tu Mapa Personal y todos tus grupos, mostrando en cada tarjeta la insignia del espacio al que pertenece y habilitando el filtro rápido por **Espacios**.
- **Copiar o Mover Sitios entre Espacios**: Desde `⋮ > Copiar a otro espacio…` (individual) o desde la tabla de `/admin` y `/group-admin` (copia masiva) puedes copiar o **mover** sitios a otro grupo o a tu Mapa Personal. El sistema detecta duplicados y te permite elegir entre **Conservar ambos** (`(copia)`), **Reemplazar existente** u **Omitir**, con opción **Deshacer** durante 10 minutos.
- **Enlaces de Invitación y Solicitudes de Unión (`/groups/join/[token]`)**:
  - Genera enlaces compartibles con **caducidad configurable** (7 días, 30 días o sin caducidad), **límite de usos (`maxUses`, 1 único uso por defecto)** y **revocación anticipada**, quedando invalidados automáticamente tras usarse.
  - Si activas **«Los enlaces requieren aprobación»**, quienes usen el enlace quedarán pendientes hasta que un administrador del grupo los apruebe o rechace en `/group-admin > Miembros`.
  - Si quien abre el enlace aún no tiene cuenta, puede **registrarse directamente desde la propia invitación del grupo** (sin necesitar un segundo enlace de plataforma ni registro público abierto), creando su cuenta y su Mapa Personal a la vez. Además, al compartir el enlace por WhatsApp, Telegram o iMessage, se genera automáticamente una **tarjeta Open Graph (`1200×630`)** con el nombre del grupo, anfitrión y número de miembros y locales.
- **Roles y Permisos (con Leyenda Integrada)**:
  - **Roles globales:** `SUPERADMIN` (primer usuario en `/setup`, control total de la plataforma) y `USUARIO` (cuentas posteriores con su Mapa Personal privado).
  - **Roles dentro de cada grupo:** `CREADOR` (propietario principal, puede transferir o eliminar el grupo), `ADMIN GRUPO` (gestiona miembros, solicitudes, taxonomía, sitios, papelera y API) y `MIEMBRO` (añade, comenta y registra visitas).
- **Panel de Administración por Grupo (`/group-admin`) y Moderación de Autoría**:
  - Los administradores de un grupo acceden a `/group-admin` para gestionar **Estadísticas del grupo**, **Sitios** (copia/movimiento masivo, fusión y **agrupación múltiple de sedes**, **Salud de datos** con filtros **«Posibles duplicados»** y **«Mismo nombre»**, botón **Omitir / Restaurar** para descartar falsos positivos, y **Papelera de 30 días**), **Miembros, solicitudes e invitaciones** (con códigos QR optimizados), **Planes y etiquetas propios del grupo** (plegados por defecto para mantener la vista limpia y con **fusión inteligente y por lotes de etiquetas duplicadas**) y **Ajustes** (**Exportar grupo completo**, **clave propia cifrada de Google Places API** y eliminación del grupo).
  - Si un miembro abandona un grupo, sus sitios y comentarios permanecen en el grupo. Al eliminar una cuenta desde `/admin > Usuarios`, el superadministrador puede conservar su historial bajo la cuenta fantasma **`👻 @usuario_eliminado`**, reasignarlo al creador de cada grupo o purgarlo; además, los administradores pueden **elegir o reasignar el autor** al **añadir (`/new`)**, editar un sitio o editar un comentario.
  - El panel global `/admin` queda reservado exclusivamente al **Superadministrador** de la instancia.

---

## 6. Mapa Interactivo y Geolocalización (PostGIS)

- **Motor Geoespacial PostGIS**: Almacena las ubicaciones con el tipo nativo `geography(Point, 4326)`, permitiendo búsquedas espaciales indexadas por radio de distancia ultra rápidas.
- **Cálculo de Distancia «Cerca de mí»**: Con un solo clic en *Cerca de mí*, el navegador solicita tu ubicación GPS y calcula la distancia exacta en metros o kilómetros utilizando la fórmula esférica de Haversine en cliente y PostGIS en servidor.
- **Clustering Espacial Dinámico**: Cuando hay muchos locales concentrados en una misma zona urbana, el mapa los agrupa automáticamente en clústeres numéricos interactivos que se expanden al hacer zoom.
- **Tiles sin Coste, Capa Oscura Automática y Tooltips**: Incluye **Callejero (OpenStreetMap)**, **Oscuro** (sincronizado automáticamente con el tema claro/oscuro de la app, sin API keys ni costes) y **Satélite (Esri)** desde el selector de capas, además de **tooltips con el nombre** al pasar el ratón por los pines y resaltado sincronizado al pasar el cursor por cualquier tarjeta.
- **Importador Inteligente y Protección Anti-Duplicados**: Al pegar un enlace acortado (`maps.app.goo.gl`, `g.co/kgs`, `share.google`), un enlace de Apple Maps (`maps.apple.com`) o unas coordenadas (`40.4168, -3.7038`), el servidor resuelve ubicación y nombre, rellena la ficha automáticamente y genera la URL canónica de Google Maps. Antes de guardar en `/new`, comprueba en el servidor si ya existe el establecimiento en ese espacio (por enlace/Place ID, nombre y distancia ampliada, dirección o ciudad) y solicita confirmación explícita (*«Guardar de todos modos»*) para evitar duplicados accidentales.

---

## 7. Importación, Exportación y Copias de Seguridad

En el modal de **Importar / Exportar** (`📦`) dispones de herramientas completas para migrar o respaldar tu catálogo:

### 📤 Formatos de Exportación
- **PDF (Estándar 1.4)**: Generador nativo que produce un catálogo imprimible en A4 con tipografía Helvetica, cabecera formal, paginación dinámica, enlace directo a Google Maps (`[Ver en Google Maps]`), rangos de precio limpios y soporte completo de acentos y caracteres especiales.
- **JSON**: Volcado estructurado con todas las propiedades, etiquetas y categorías.
- **CSV**: Compatible con Excel, Google Sheets y LibreOffice Calc.
- **GeoJSON**: Formato estándar para SIG (Sistemas de Información Geográfica) como QGIS o ArcGIS.
- **KML**: Compatible con Google Earth y Google My Maps.
- **GPX**: Formato GPS estándar con waypoints para dispositivos Garmin, OsmAnd o wikiloc.

### 📥 Formatos de Importación
- Archivos `.json`, `.geojson`, `.kml`, `.gpx` y `.csv` (incluidos los CSV/GeoJSON exportados desde **Google Takeout / Google Maps** en español o inglés, limpiando BOM UTF-8 y reconociendo cabeceras con tildes como `Título`, `Nota`, `Comentario`, `URL` y `Etiquetas`).
- **Pegado en bloque de enlaces (`maps.app.goo.gl`, `share.google`, `maps.apple.com` y coordenadas)**: Desde la pestaña *Importar* puedes pegar hasta 20 enlaces o pares de coordenadas juntos para resolver automáticamente sus nombres, ubicaciones y URLs canónicas de Google Maps antes de importarlos evitando duplicados.
- Detección y omisión automática de duplicados dentro del espacio destino por enlace de Google Maps (`mapsUrlKey`) o nombre normalizado, con vista previa interactiva antes de confirmar la importación.
- **Auto-creación de Ocasiones y Tags**: Al importar datos que contengan categorías u ocasiones temáticas, el sistema las registra automáticamente en el catálogo de `occasions` y `tags`, auto-sincronizando los selectores y filtros.
- **Detección Automática de Enlaces (LinkifiedText)**: Cualquier URL presente en notas personales o comentarios se transforma automáticamente en un enlace web seguro clicable.

### 🛡️ Copia de Seguridad y Administración Avanzada (Panel Admin `/admin`)
- **Ruta Dedicada `/admin` Escalable en 5 Secciones y Paginación Completa**: El panel de Superadministración vive en su propia ruta protegida (`/admin`) con menú lateral fijo en escritorio (y desplegable en móvil) organizado en 5 áreas claras: **Resumen** (KPIs + Top grupos activos), **Grupos** (directorio paginado con acceso directo a `/group-admin`), **Usuarios** (cuentas + sub-pestaña de Invitaciones de plataforma reutilizables, modal «Grupos y roles», baja segura con reasignación y leyenda de permisos), **Sitios** (moderación global con filtro por Espacio/Grupo, copia masiva con resolución de conflictos, **Salud de datos** con agrupación múltiple de sedes y botón **Omitir / Restaurar**, y **Papelera paginada**) y **Sistema y Auditoría** (sub-pestañas General y Acceso con cupos de API, Datos Demo y Auditoría). Todos los listados administrativos recuerdan tu preferencia de elementos por página (`5`, `10`, `20`, `50` o `Todos`) en el navegador.
- **Roles Claros con Leyenda Integrada**: El primer usuario creado en `/setup` es **SUPERADMIN** (control global de la plataforma). Los usuarios posteriores se registran como **USUARIO** (con su Mapa Personal privado) y adquieren rol de **CREADOR** o **ADMIN GRUPO** únicamente en los grupos que creen o donde sean promovidos. Tanto `/admin > Usuarios` como `/group-admin > Miembros` incluyen una leyenda desplegable explicando qué hace cada rol.
- **Alerta Automática de Credenciales por Defecto (`admin / admin`)**: Si el modo demo auto-reiniciable está desactivado y la cuenta `admin` conserva la contraseña por defecto, `/admin` muestra un aviso prioritario con acceso directo a Usuarios para cambiarla.
- **Analítica Global en Tiempo Real**: Panel con 6 indicadores KPI, pulso de actividad de los últimos 30 días, ranking de top contribuidores, sitios más populares y distribuciones por ciudades, planes, precios y etiquetas.
- **Backup por Lote de Sitios**: Desde la tabla de establecimientos, los administradores pueden seleccionar casillas de verificación de sitios específicos y descargar una copia de seguridad JSON exclusiva de los mismos.
- **Datos Demo Genéricos y Demo con Reinicio Automático (con bloqueo anti-cambios)**: Desde `/admin > Sistema y Auditoría > Demo` puedes cargar un entorno demo integral sin datos personales ni de Granada (**4 grupos completos**: `Grupo Demo Gastro`, `Ruta Gastronómica España`, `Viajeros Foodie & Brunch` y `Mesa Especial & Vinos` con **41 establecimientos** —multisede agrupados, local cerrado, pareja para Salud de datos y 1 local recuperable en Papelera—, Mapas Personales para `admin` y `demo`, **7 guías públicas de distintos usuarios y espacios con votos escalonados en `/explore`**, autolistas, invitaciones activas, solicitud pendiente, encuestas abiertas y cerradas, usuarios `demo / demo` y `*_demo` y administrador `admin / admin`) o borrarlo de forma selectiva sin tocar tus sitios propios. También puedes activar la **Demo con reinicio automático** (cada `30 min` a `24 h`) eligiendo entre reiniciar solo el entorno demo o **toda la instancia (sandbox público)** —recomendado si cualquiera puede editar la web demo, ya que limpia por completo ediciones y taxonomías extra dejando la instancia solo con los datos de demostración—, mostrando siempre ambas credenciales (`admin / admin` y `demo / demo`) con autorrelleno en `/login`. Para evitar que un visitante que entre con `admin / admin` desactive el auto-reinicio, borre la demo o restaure copias, puedes establecer un **PIN maestro de bloqueo** cifrado con Argon2id desde la propia UI (recuperable con `docker compose exec app node scripts/reset-admin-password.mjs --unlock-demo`) o bloquearlo de forma inmutable en el servidor mediante `DEMO_AUTO_RESET_LOCKED=true` / `DEMO_AUTO_RESET_ENABLED=true` en `.env`.
- **Interruptor de «Explorar Listas» (`/admin > Sistema y Auditoría > General y Acceso`)**: Permite activar o desactivar bajo demanda la pestaña pública `/explore` (oculta por defecto cuando una instancia tiene pocos usuarios privados).
- **Recuperación de Contraseña de Superadmin por CLI en Docker**: Si pierdes el acceso de administración, puedes restablecer la clave desde el contenedor sin entrar en la UI ejecutando `docker compose exec app node scripts/reset-admin-password.mjs --password "TuNuevaClaveSegura"` (o `--list` / `--generate`), invalidando automáticamente sesiones antiguas.
- **Landing Pública (`/landing`), Visor de Listas (`view.html`), SEO y Dominios Separados**: GastroMap incluye en `landing/` una página de presentación estática rediseñada (con la comparativa **Android normal vs. Versión autohospedada**, aclarando que las **votaciones/encuestas son exclusivas de Docker**, sección **Cómo funciona compartir listas** y descarga oficial en **[Google Play](https://play.google.com/store/apps/details?id=com.alebupal.gastromap)**), etiquetas SEO (`sitemap.xml`, `robots.txt`, JSON-LD, `favicon.png`, `og-image.png` y `og-image.svg`), su visor de documentación (`landing/docs.html`) y el **visor estático de listas (`landing/view.html`)** para abrir enlaces comprimidos (`#hash`) o JSON externos (`?src=`) sin servidor. Configurable mediante `NEXT_PUBLIC_LANDING_URL` (`LANDING_URL`), `NEXT_PUBLIC_APP_URL` y `SERVER_ACTION_ALLOWED_ORIGINS` para servir la landing indexable en `https://gastromap.duckdns.org/` y la app privada/demo con bloqueo `noindex` en `https://demo.gastromap.duckdns.org/` (enlazada desde todos los pies de página de la aplicación). Dentro de la webApp, `/docs` lee siempre los documentos locales de la propia instancia en español e inglés.
- **Exportación Story PNG (`1080×1920`) y formato estándar `.gastromap`**: Desde **Mis listas** y las **guías públicas (`/guide/[slug]`)** puedes generar imágenes verticales listas para Instagram Stories / WhatsApp (temas `Cálido`, `Oscuro`, `Claro` y QR opcional), descargar el archivo portable `.gastromap` o copiar un **Enlace sin servidor (`view.html#hash`)**.
- **Zona de Peligro — Resetear Aplicación**: Herramienta irreversible para vaciar completamente la base de datos (sitios, comentarios, grupos, miembros e invitaciones) conservando únicamente la cuenta del administrador actual.
- **Copia de Seguridad y Restauración Integral**: En el Panel de Administración > Ajustes > Copia de Seguridad, puedes descargar un volcado íntegro en JSON de todas las tablas relacionales y **restaurarlo** en cualquier momento (incluso en una nueva instalación tras `/setup`, conservando automáticamente tu sesión activa y todas las referencias del backup).
- **Entrar como Usuario (Suplantación Segura)**: Desde `/admin > Usuarios`, los administradores pueden pulsar **«Entrar como»** en cualquier cuenta activa para ver GastroMap exactamente como ese usuario. Un banner superior fijo indica en todo momento la cuenta activa e incluye un botón **«Cerrar sesión»** para regresar al panel de administración con registro automático en auditoría.
- **Versión y Actualizaciones Automáticas**: La aplicación consulta automáticamente GitHub Releases (`/api/version`) y muestra una píldora interactiva en la cabecera cuando hay una versión más reciente disponible. Desde `/admin > Configuración` puedes ver la versión instalada y forzar una comprobación inmediata con **«Comprobar ahora»**.

---

## 8. Internacionalización y Multi-idioma (i18n)

GastroMap cuenta con un sistema de traducción dinámico y extensible inspirado en el flujo de trabajo de TVSpy:

- **Idiomas Soportados**: Español (`es`) e Inglés (`en`).
- **Selector en la Cabecera y Perfil**: Menú desplegable en la barra superior y selector en la edición de perfil, con persistencia tanto en cookie segura (`gastromap_lang`) como en la base de datos de usuario (`users.locale`).
- **Sincronización Bidireccional por Hoja de Cálculo**:
  - `src/locales/es.json` y `src/locales/en.json`: Diccionarios estructurados consumidos por la aplicación.
  - `src/locales/translations.csv`: Hoja de cálculo tabular donde cada columna representa un idioma.
  - **Añadir un nuevo idioma** es tan sencillo como añadir una columna al archivo CSV y ejecutar el conversor.
- **Comandos CLI disponibles**:
  ```bash
  npm run i18n:export   # Exporta todos los JSON a translations.csv
  npm run i18n:import   # Regenera los archivos JSON desde translations.csv
  npm run i18n:check    # Audita claves que falten en algún idioma
  ```

---

## 9. Seguridad y Control de Acceso

- **Cifrado de Contraseñas con Argon2id**: Los hashes de contraseñas emplean el algoritmo ganador de la Password Hashing Competition (PHC) con salt aleatorio y resistencia a ataques GPU/ASIC.
- **Rate Limiting en Memoria**: Protección automática contra ataques de fuerza bruta en los endpoints de autenticación (`/login`), registro y validación de tokens de grupo.
- **Cabeceras de Seguridad HTTP (Strict Security Headers)**:
  - `X-Frame-Options: SAMEORIGIN` (protección contra Clickjacking).
  - `X-Content-Type-Options: nosniff` (protección contra MIME-sniffing).
  - `Referrer-Policy: strict-origin-when-cross-origin`.
  - `Permissions-Policy: geolocation=(self), camera=(), microphone=()`.
  - `Content-Security-Policy`: Restricción estricta de orígenes autorizados para scripts, estilos, fuentes, imágenes y conexiones de tiles.
- **Protección Anti-SSRF y Cookies Seguras**: La resolución de enlaces acortados de Google Maps valida estrictamente dominios oficiales y bloquea IPs privadas/locales en saltos y redirecciones; las cookies `HttpOnly` activan `Secure` automáticamente detrás de proxies HTTPS (`x-forwarded-proto: https`).
- **Aislamiento de Grupos y Permisos**: Las Server Actions validan en cada consulta la pertenencia del usuario a los grupos privados antes de exponer datos o permitir operaciones.
- **Registro de Auditoría (`audit_logs`)**: Registro histórico en base de datos de acciones administrativas críticas (borrados masivos, reseteos de claves, descargas de backups).

---

## 10. Arquitectura Técnica y Escalabilidad

GastroMap está construido bajo los principios de modularidad, tipado estricto y alto rendimiento:

```
┌────────────────────────────────────────────────────────┐
│                   Cliente Web (PWA)                    │
│   Next.js 16 App Router • Tailwind CSS • Leaflet Maps  │
└───────────────────────────▲────────────────────────────┘
                            │ Server Actions / REST API
┌───────────────────────────▼────────────────────────────┐
│                    Servidor Node.js                    │
│   i18n Engine • Rate Limiting • Argon2 • Geo Parser    │
└───────────────────────────▲────────────────────────────┘
                            │ Drizzle ORM
┌───────────────────────────▼────────────────────────────┐
│              PostgreSQL 16 + PostGIS 3.4               │
│   Índices GiST espaciales • Relaciones en Cascada      │
└────────────────────────────────────────────────────────┘
```

- **Single Source of Truth de Versión**: La versión de la aplicación se centraliza en `package.json` y se consume en cliente y servidor a través de `src/lib/version.ts`.
- **Diseño Visual e Identidad (Stitch UI/UX)**: Interfaz construida con la tipografía geométrica Plus Jakarta Sans, paleta gastronómica cálida, avatares de iniciales y conmutador segmentado para temas claro y oscuro.
- **Drizzle ORM con TypeScript**: Migraciones versionadas en `drizzle/` aplicables de forma determinista y tipos inferidos para el 100% de los esquemas.
- **Caché Offline Integral y PWA con Atajos**: Service Worker (`/sw.js`) con almacenamiento local que precachea la aplicación, almacena en caché las teselas de mapas (`gastromap-tiles-v1`), permite descargar listas enteras offline para viajes y ofrece respaldo completo sin conexión a internet, junto con **atajos rápidos** en el icono de la app instalada (`Añadir sitio`, `Ruleta aleatoria`, `Encuestas activas`, `Mis listas`).
- **Tests Automatizados**: Suite de pruebas nativas con `npm test` verificando consistencia de traducciones, fórmulas espaciales, seguridad y parsers.

---

## 11. Preguntas Frecuentes (FAQ)

### ¿Cómo cambio la versión de la aplicación?
Solo necesitas cambiar el campo `"version"` en [package.json](package.json). La cabecera, el pie de página, los servicios y la API adoptarán la nueva versión de manera automática.

### ¿Cómo añado un nuevo idioma (por ejemplo, Francés o Alemán)?
1. Ejecuta `npm run i18n:export` para generar `src/locales/translations.csv`.
2. Añade una nueva columna (ej. `fr` o `de`) con las traducciones en tu hoja de cálculo o editor de texto.
3. Ejecuta `npm run i18n:import` para generar automáticamente el nuevo archivo `.json`.
4. Registra el nuevo código de idioma en `src/lib/i18n/config.ts`.

### ¿Se pueden exportar e importar las rutas gastronómicas a dispositivos GPS?
Sí. El sistema soporta el estándar GPX (`.gpx`) tanto en exportación como en importación, permitiendo cargar tus sitios directamente en relojes deportivos, GPS de coche o aplicaciones como OsmAnd.

### ¿Cómo funciona la app Android en Modo Local frente al Modo Servidor?
- **Modo Local (offline)**: todos tus sitios, listas, platos y filtros se guardan directamente en tu móvil, sin cuenta ni servidor. Puedes pegar o compartir enlaces cortos de Google Maps (`maps.app.goo.gl`) y la app rellena nombre, dirección, coordenadas, provincia, municipio y categoría sugerida sin usar ninguna API Key. Además puedes guardar o compartir una copia `.json` en cualquier momento (y la app te lo recuerda cada 5 sitios nuevos).
- **Modo Servidor**: desde el menú del avatar puedes conectar la app a tu propio servidor GastroMap para usar grupos privados, encuestas, feed de actividad y guías públicas. Antes de cambiar, la app te ofrece exportar tus sitios locales en `.json` para poder importarlos después en el servidor.
- **Documentación y mapas nativos**: la guía completa (`/docs`) está disponible offline dentro de la propia app, y el botón «Cómo llegar» abre directamente Google Maps o Waze en Android.
