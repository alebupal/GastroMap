(function () {
  "use strict";

  var TRANSLATIONS = {
    es: {
      "nav.features": "Características",
      "nav.how": "Cómo funciona",
      "nav.live_demo": "Demo en vivo",
      "nav.demo_btn": "Demo en vivo ↗",
      "nav.github_short": "GitHub",
      "nav.deploy": "Despliegue",
      "nav.docs": "Documentación",
      "nav.faq": "FAQ",
      "nav.donate": "♥ Donar",
      "nav.github": "Ver en GitHub",
      "nav.lang_aria": "Cambiar idioma a inglés",
      "nav.theme_aria": "Cambiar entre modo claro y oscuro",
      "nav.menu_aria": "Abrir o cerrar menú de navegación",
      "hero.badge": "v0.5.4 · Código abierto · GPL-3.0",
      "hero.title": "Nunca más vuelvas a preguntar «¿dónde vamos hoy?»",
      "hero.subtitle":
        "GastroMap es tu webApp privada y autohospedada para guardar sitios recomendados desde Maps o redes sociales, organizarlos con amigos en grupos aislados y elegir dónde comer en segundos.",
      "hero.cta_demo": "Probar Demo en vivo ↗",
      "hero.cta_deploy": "Desplegar con Docker",
      "hero.cta_github": "Explorar en GitHub ↗",
      "hero.cta_docker": "Docker Hub",
      "hero.cta_android": "📱 App Android ↗",
      "hero.footnote":
        "Sin anuncios, sin rastreo y sin cuotas obligatorias de APIs. Tus datos siempre en tu servidor PostgreSQL.",
      "demo.group_name": "Grupo Tapeo",
      "demo.random_btn": "¿Dónde vamos hoy?",
      "demo.filter_all": "Todos",
      "demo.filter_tapas": "Tapear",
      "demo.filter_dinner": "Comer",
      "demo.filter_discover": "Por descubrir",
      "demo.branches_3": "3 sedes",
      "demo.action_fav": "★ Favorito",
      "demo.action_fav_off": "☆ Guardar",
      "demo.action_visited": "✓ Visitado",
      "demo.action_pending": "🕒 Quiero ir",
      "demo.meta_2": "Malasaña · Café / Brunch",
      "demo.meta_3": "Castellana · Cita / Especial",
      "demo.meta_4": "Ruzafa · Informal / Grupos",
      "a11y.skip_main": "Saltar al contenido principal",
      "nav.back_top": "Volver arriba",
      "page.title": "GastroMap — Mapa gastronómico privado, colaborativo y autohospedado",
      "page.desc":
        "Guarda, organiza y decide con tus amigos o familia dónde comer, tapear o cenar. Mapa Leaflet gratuito sin API key, grupos privados por QR, sedes agrupadas, listas de viaje y PWA offline con Docker.",
      "demo.badge_new": "✨ Nuevo",
      "demo.legend_visited": "Visitado",
      "demo.legend_pending": "Pendiente",
      "demo.random_pick": "🎲 Plan sugerido:",
      "highlights.selfhosted": "100 % Autohospedado en Docker",
      "highlights.no_api": "Mapa Leaflet gratuito sin API key",
      "highlights.pwa": "PWA instalable + cola Offline",
      "highlights.spaces": "Mapa Personal y Grupos aislados",
      "highlights.i18n": "Multi-idioma (ES / EN)",
      "features.eyebrow": "Todo lo que incluye",
      "features.title": "Diseñado para guardar rápido y decidir en equipo",
      "features.subtitle":
        "Desde que compartes un enlace en el móvil hasta que votáis en el grupo o planificáis una ruta de viaje por días.",
      "features.f1_title": "Alta ultrarrápida e importación",
      "features.f1_desc":
        "Comparte desde Google Maps, Apple Maps, Instagram o TikTok, pega listas de WhatsApp/Notas o importa Google Takeout (CSV, GeoJSON, KML, GPX) evitando duplicados.",
      "features.f2_title": "Mapa Leaflet sin API key y oscuro",
      "features.f2_desc":
        "Teselas gratuitas OpenStreetMap, Satélite Esri y capa Oscura sincronizada con el tema. Búsqueda en zona, radio sin GPS, clustering y múltiples sedes.",
      "features.f3_title": "Grupos privados y Mapa Personal",
      "features.f3_desc":
        "Espacios aislados con invitación única de un solo uso (registro y acceso en un paso), notas privadas, comentarios y panel propio de grupo.",
      "features.f4_title": "Filtros inteligentes y guardados",
      "features.f4_desc":
        "Filtra por ubicación, precio o nota, usa «Para ahora» según la hora o «💎 Joyas del grupo», busca con ⌘K y guarda tus combinaciones favoritas.",
      "features.f5_title": "Decide en segundos qué hacer hoy",
      "features.f5_desc":
        "Asistente guiado, ruleta aleatoria, torneo 1 vs 1, comparador lado a lado, encuestas en vivo con el grupo y ordenación inteligente «Para ti».",
      "features.f6_title": "Listas, Viajes y Explorar",
      "features.f6_desc":
        "Rutas por días ordenadas por cercanía, autolistas dinámicas, exportación PDF/GPX/KML/ICS, guías públicas y directorio Explorar con votos Up.",
      "features.f7_title": "Pasaporte, «Wrapped» y PNG",
      "features.f7_desc":
        "Ciudades conquistadas, ranking amistoso, resumen anual interactivo y descarga de tarjetas PNG listas para compartir en WhatsApp o Stories.",
      "features.f8_title": "App Android Dual, PWA y Offline",
      "features.f8_desc":
        "Úsala en local en Android sin servidor (mapa, listas, platos y copias JSON) o conéctate a tu servidor Docker/PWA con cola offline sin cobertura y valoración en un toque.",
      "how.eyebrow": "Flujo en 3 pasos",
      "how.title": "De la recomendación al plan cerrado en tres gestos",
      "how.s1_title": "Guarda al instante",
      "how.s1_desc":
        "Pega un enlace de Google Maps o compártelo desde el móvil. GastroMap extrae ubicación, ciudad, categoría y evita duplicados automáticamente.",
      "how.s2_title": "Organiza con tu gente",
      "how.s2_desc":
        "Separa tu Mapa Personal de tus grupos de amigos mediante enlaces QR, agrupa sucursales, añade etiquetas, ocasiones y listas de viaje.",
      "how.s3_title": "Filtra, vota y ve",
      "how.s3_desc":
        "Combina «Para ahora», cercanía, nota o joyas del grupo, vota o genera una tarjeta PNG, y abre la ruta en Maps o Waze.",
      "live_demo.eyebrow": "Demo interactiva online",
      "live_demo.title": "Prueba GastroMap ahora sin instalar nada",
      "live_demo.subtitle":
        "Accede a nuestra instancia de demostración en vivo (demo.gastromap.duckdns.org) con datos precargados. Se reinicia automáticamente de forma periódica para que puedas probar todo con total libertad.",
      "live_demo.url_label": "URL oficial de la Demo",
      "live_demo.open_btn": "Abrir Demo ahora ↗",
      "live_demo.admin_badge": "Superadmin",
      "live_demo.admin_title": "Cuenta Administradora",
      "live_demo.admin_desc":
        "Acceso completo a /admin, gestión de usuarios, grupos, salud de datos, copias de seguridad y auto-reinicio demo.",
      "live_demo.user_badge": "Usuario estándar",
      "live_demo.user_title": "Cuenta Normal",
      "live_demo.user_desc":
        "Explora el Grupo Demo y tu Mapa Personal, vota planes, crea listas de viaje, valora restaurantes y prueba las sucursales.",
      "live_demo.user_label": "Usuario",
      "live_demo.pass_label": "Contraseña",
      "live_demo.copy": "Copiar",
      "live_demo.copied": "¡Copiado ✓!",
      "live_demo.landing_note":
        "Web oficial del proyecto: gastromap.duckdns.org · Aplicación de pruebas: demo.gastromap.duckdns.org/",
      "deploy.eyebrow": "Despliegue en 1 minuto",
      "deploy.title": "Levántalo en tu servidor con Docker Compose",
      "deploy.subtitle":
        "Solo necesitas Docker y PostgreSQL con PostGIS. Copia esta configuración en tu archivo docker-compose.yml, define una contraseña segura y ejecuta:",
      "deploy.c1": "✓ Migraciones automáticas de base de datos al arrancar.",
      "deploy.c2":
        "✓ Asistente inicial /setup para crear la cuenta administradora y datos demo opcionales.",
      "deploy.c3": "✓ Copias de seguridad completas descargables y recuperación CLI desde Docker.",
      "deploy.hub_btn": "Imagen en Docker Hub ↗",
      "deploy.releases_btn": "Ver Releases ↗",
      "deploy.android_btn": "📱 Descargar App Android ↗",
      "deploy.env_summary": "⚙️ Ver variables .env opcionales recomendadas",
      "deploy.env_desc":
        "Útil para configurar dominio detrás de proxy inverso o activar una demo pública auto-reiniciable bloqueada:",
      "preview.eyebrow": "Vistas reales de la app",
      "preview.title": "Un vistazo por dentro a cada modo",
      "preview.subtitle":
        "Cambia de pestaña para ver cómo lucen el mapa con varias sedes, las rutas de viaje, tu Pasaporte y las votaciones en vivo.",
      "preview.tab_map": "🗺️ Mapa y Sedes",
      "preview.tab_trips": "🧳 Viajes y Explorar",
      "preview.tab_stats": "📊 Pasaporte y Wrapped",
      "preview.tab_polls": "🗳️ Encuestas y Móvil",
      "preview.map_badge": "📍 3 sedes agrupadas",
      "preview.map_desc":
        "Centro · La Zubia · Zona Norte — Mismas notas, comentarios y favoritos compartidos entre todas sus sucursales.",
      "preview.map_dark_title": "Capa oscura automática (sin API key)",
      "preview.map_dark_note":
        "Elige qué sede centrar en Leaflet o pulsa «Ver todas las sedes» para encuadrarlas a la vez.",
      "preview.trips_badge": "Guía pública · 3 días",
      "preview.trips_title": "Ruta Fin de Semana en Madrid",
      "preview.trips_export_badge": "Exportación y ruta",
      "preview.trips_export_desc":
        "Ordena paradas por cercanía, marca tu checklist local sin registro y descarga la ruta en segundos.",
      "preview.stats_cities": "Ciudades",
      "preview.stats_countries": "Países",
      "preview.stats_visited": "Visitados",
      "preview.stats_desc":
        "Pasaporte geográfico, ranking amistoso del grupo y tarjetas Wrapped listas para compartir.",
      "preview.stats_rank_title": "🏆 Ranking del grupo",
      "preview.polls_badge": "🗳️ Encuesta abierta",
      "preview.polls_title": "¿Dónde cenamos este viernes?",
      "preview.polls_pwa_badge": "PWA móvil + Offline",
      "preview.polls_pwa_desc":
        "Comparte la encuesta al WhatsApp del grupo, desempata al azar si empatan y vota o puntúa del 1 al 10 incluso sin cobertura.",
      "compare.eyebrow": "¿Por qué GastroMap?",
      "compare.title": "Mucho más que listas sueltas en Google Maps o chats",
      "compare.col_feat": "Capacidad",
      "compare.col_other": "Maps / Notas / Chats",
      "compare.yes": "✓ Incluido",
      "compare.no": "✕ No disponible",
      "compare.r1_label": "Grupos privados aislados + Mapa Personal",
      "compare.r1_no": "Listas mezcladas o difíciles de moderar",
      "compare.r2_label": "Votaciones en vivo, Ruleta y «Para ahora»",
      "compare.r3_label": "Sin API keys de pago ni rastreo publicitario",
      "compare.r3_no": "Perfilado comercial y anuncios",
      "compare.r4_label": "Modo Viaje por días + PDF / GPX / KML / ICS",
      "compare.r5_label": "Cola offline sin cobertura (PWA)",
      "compare.r5_no": "Limitado / solo lectura",
      "compare.r6_label": "100 % autohospedado en Docker con backups JSON",
      "compare.r6_no": "Dependiente de la nube del proveedor",
      "deploy.copy": "Copiar YAML",
      "deploy.copied": "¡Copiado ✓!",
      "docs.eyebrow": "Centro de documentación",
      "docs.title": "Consulta la guía, el README y el Changelog",
      "docs.subtitle":
        "Accede directamente a la documentación local servida desde la propia aplicación o a los ficheros oficiales del repositorio.",
      "docs.card_docs_title": "Documentación (Docs)",
      "docs.card_docs_desc":
        "Manual completo de uso para usuarios, administradores de grupo y superadministradores de la plataforma.",
      "docs.card_readme_title": "README del proyecto",
      "docs.card_readme_desc":
        "Resumen funcional, arquitectura técnica, variables de entorno y guía rápida de despliegue con Docker.",
      "docs.card_changelog_title": "Changelog y versiones",
      "docs.card_changelog_desc":
        "Historial detallado con todas las mejoras, correcciones y novedades publicadas en cada versión.",
      "docs.open_btn": "Abrir documento ↗",
      "plans.eyebrow": "Transparente y sin sorpresas",
      "plans.title": "Gratis en tu servidor, flexible en Android",
      "plans.subtitle":
        "La versión autohospedada en Docker siempre es 100 % gratuita y sin anuncios. En Google Play puedes usarla gratis o quitar los anuncios con el plan que prefieras.",
      "plans.p1_title": "Self-Hosted (Web / Docker)",
      "plans.p1_desc":
        "0 € para siempre · GPL-3.0. Grupos ilimitados, encuestas, guías públicas, PWA y cero publicidad.",
      "plans.p1_cta": "Desplegar gratis →",
      "plans.p2_title": "App Android (Gratis)",
      "plans.p2_desc":
        "Modo Local offline + conexión a tu servidor GastroMap, con un banner discreto para sostener la app.",
      "plans.p2_cta": "Descargar Android ↗",
      "plans.p3_title": "Android Sin Anuncios",
      "plans.p3_desc":
        "Suscripción mensual, anual o pago único de por vida en Google Play para eliminar los anuncios y apoyar el proyecto.",
      "plans.p3_cta": "Ver preguntas frecuentes →",
      "faq.eyebrow": "Preguntas frecuentes",
      "faq.title": "Dudas rápidas antes de empezar",
      "faq.q1": "¿Necesito una API key de pago de Google Maps?",
      "faq.a1":
        "No. El mapa interactivo usa teselas gratuitas (OpenStreetMap, Satélite Esri y capa oscura sin clave) y resolución gratuita por OpenStreetMap/Open Graph. Opcionalmente puedes añadir una clave de Google Places API (New) con cupos mensuales configurables.",
      "faq.q2": "¿Se puede usar en el móvil como una app nativa?",
      "faq.a2":
        "Sí. GastroMap es una PWA instalable en iOS y Android (con Web Share Target y cola offline) y cuenta además con modo dual Android para guardar tu mapa personal 100 % en local en el teléfono o conectarte a tu propio servidor cuando quieras.",
      "faq.q3": "¿Mis sitios personales se mezclan con los de mis grupos?",
      "faq.a3":
        "Nunca. Cada grupo y tu Mapa Personal están completamente aislados con sus propios locales, etiquetas, planes y listas, aunque tú puedes cambiar de espacio desde la cabecera o usar la vista combinada «Todos mis sitios».",
      "faq.q4": "¿Puedo importar sitios que ya tengo guardados en Google Maps?",
      "faq.a4":
        "Sí. Puedes importar archivos de Google Takeout (CSV o GeoJSON), KML, GPX, JSON o pegar listas y mensajes de WhatsApp o Notas con enlaces mezclados, con vista previa y detección automática de duplicados.",
      "faq.q5": "¿Cómo se agrupan restaurantes con varias sedes?",
      "faq.a5":
        "Al añadir un local coincidente o desde «Salud de datos» puedes agrupar varias sucursales dentro de una misma ficha, compartiendo notas y comentarios y eligiendo exactamente qué sede centrar al pulsar Mapa.",
      "faq.q6": "¿Cómo funciona la demo auto-reiniciable o recuperar clave admin?",
      "faq.a6":
        "Desde /admin puedes activar el reinicio automático (cada 30 min a 24 h) para restaurar toda la instancia sandbox con admin/admin y demo/demo. Si olvidas la clave en un servidor privado, ejecutas el script CLI scripts/reset-admin-password.mjs en Docker.",
      "faq.q7": "¿Cómo invito a mis amigos a un grupo si aún no tienen cuenta?",
      "faq.a7":
        "Con un único enlace de invitación de grupo (/groups/join/…), tus amigos pueden registrarse directamente creando su cuenta y su Mapa Personal y unirse en un paso, incluso si el registro público está cerrado. Por defecto, cada enlace queda invalidado automáticamente tras usarse.",
      "faq.q8": "¿Puedo compartir listas o rutas con personas sin cuenta?",
      "faq.a8":
        "Sí. Puedes marcar cualquier lista como pública para generar una guía de solo lectura (/guide/…) con mapa, itinerario por días, checklist local y exportación en PDF/ICS, o descargar tarjetas PNG de cualquier local o plan listas para enviar por WhatsApp o Stories.",
      "faq.q9": "¿Cómo hago copias de seguridad y qué pasa si borro algo por error?",
      "faq.a9":
        "Desde /admin puedes descargar y restaurar copias completas de toda la base de datos en formato JSON en cualquier momento. Además, cada grupo cuenta con una Papelera de 30 días para recuperar con un clic cualquier sitio eliminado.",
      "faq.q10": "¿Qué privacidad y requisitos necesita mi servidor Docker?",
      "faq.a10":
        "GastroMap es 100 % autohospedado (Docker + PostgreSQL/PostGIS), sin anuncios, telemetría ni rastreo. Tus notas y valoraciones privadas solo las ves tú, y funciona con soltura desde unos 512 MB de RAM.",
      "footer.demo": "Demo en vivo",
      "footer.docs": "Documentación",
      "footer.readme": "README",
      "footer.changelog": "Changelog",
      "footer.donate": "Donar ♥",
      "support.eyebrow": "Proyecto independiente y gratuito",
      "support.title": "Apoya el desarrollo de GastroMap",
      "support.desc":
        "GastroMap es software libre (GPL-3.0), sin anuncios ni suscripciones. Si te ayuda a descubrir y organizar sitios con tu gente, puedes contribuir con una pequeña donación para mantener el proyecto vivo.",
      "support.cta_paypal": "♥ Invítanos a una tapa (PayPal)",
      "support.cta_star": "⭐ Dar estrella en GitHub",
    },
    en: {
      "nav.features": "Features",
      "nav.how": "How it works",
      "nav.deploy": "Deploy",
      "nav.docs": "Docs",
      "nav.faq": "FAQ",
      "nav.donate": "♥ Donate",
      "nav.github": "View on GitHub",
      "nav.lang_aria": "Switch language to Spanish",
      "nav.theme_aria": "Toggle light and dark theme",
      "nav.menu_aria": "Open or close navigation menu",
      "hero.badge": "v0.5.4 · Open Source · GPL-3.0",
      "hero.title": "Never ask \"where should we go today?\" again",
      "hero.subtitle":
        "GastroMap is your private self-hosted webApp to save recommended restaurants from Maps or social media, organize them with friends in isolated groups, and decide where to eat in seconds.",
      "hero.cta_deploy": "Deploy with Docker",
      "hero.cta_github": "Explore on GitHub ↗",
      "hero.cta_docker": "Docker Hub",
      "hero.cta_android": "📱 Android App ↗",
      "hero.footnote":
        "No ads, no tracking, and no mandatory API fees. Your data always stays in your own PostgreSQL database.",
      "demo.group_name": "Tapas Crew",
      "demo.random_btn": "Where to go?",
      "demo.filter_all": "All",
      "demo.filter_tapas": "Tapas",
      "demo.filter_dinner": "Dining",
      "demo.filter_discover": "Undiscovered",
      "demo.branches_3": "3 branches",
      "demo.action_fav": "★ Favorite",
      "demo.action_fav_off": "☆ Save",
      "demo.action_visited": "✓ Visited",
      "demo.action_pending": "🕒 Want to go",
      "demo.meta_2": "Malasaña · Café / Brunch",
      "demo.meta_3": "Castellana · Date / Special",
      "demo.meta_4": "Ruzafa · Casual / Groups",
      "a11y.skip_main": "Skip to main content",
      "nav.back_top": "Back to top",
      "page.title": "GastroMap — Private, collaborative self-hosted food map",
      "page.desc":
        "Save, organize, and decide where to eat with friends or family. Key-free Leaflet maps, QR-invited private groups, multi-branch venues, trip lists, and offline PWA in Docker.",
      "demo.badge_new": "✨ New",
      "demo.legend_visited": "Visited",
      "demo.legend_pending": "Want to go",
      "demo.random_pick": "🎲 Tonight's pick:",
      "highlights.selfhosted": "100% Self-Hosted in Docker",
      "highlights.no_api": "Free Leaflet map without API keys",
      "highlights.pwa": "Installable PWA + Offline queue",
      "highlights.spaces": "Personal Map & isolated Groups",
      "highlights.i18n": "Multi-language (ES / EN)",
      "features.eyebrow": "Everything included",
      "features.title": "Built to save fast and decide together",
      "features.subtitle":
        "From sharing a link on your phone to voting in a friend group or planning a multi-day food itinerary.",
      "features.f1_title": "Ultra-fast capture & bulk import",
      "features.f1_desc":
        "Share from Google Maps, Apple Maps, Instagram, or TikTok, paste WhatsApp/Notes lists, or import Google Takeout (CSV, GeoJSON, KML, GPX) with duplicate detection.",
      "features.f2_title": "Key-free Leaflet map & Dark mode",
      "features.f2_desc":
        "Free OpenStreetMap, Esri Satellite, and theme-synced Dark tiles. Viewport search, radius pin without GPS, clustering, and multi-branch support.",
      "features.f3_title": "Private groups & Personal Map",
      "features.f3_desc":
        "Strictly isolated spaces with single-use invite links (signup & join in one step), private notes, comments, and dedicated group admin.",
      "features.f4_title": "Smart & saved filters",
      "features.f4_desc":
        "Filter by location, price, or rating, use \"For right now\" by time of day or \"💎 Group gems\", search with ⌘K, and save favorite presets.",
      "features.f5_title": "Decide where to eat in seconds",
      "features.f5_desc":
        "Guided wizard, random roulette, 1v1 tournament, side-by-side compare, live group polls, and smart \"For you\" ranking.",
      "features.f6_title": "Lists, Trips & Explore directory",
      "features.f6_desc":
        "Day-by-day itineraries sorted by proximity, dynamic auto-lists, PDF/GPX/KML/ICS exports, public guides, and Explore with Up votes.",
      "features.f7_title": "Passport, Wrapped & PNG cards",
      "features.f7_desc":
        "Track conquered cities, friendly group leaderboards, interactive annual Wrapped, and downloadable PNG cards for WhatsApp or Stories.",
      "features.f8_title": "Dual Android App, PWA & Offline",
      "features.f8_desc":
        "Run your Personal Map 100% locally on Android with no server (map, lists, dishes & JSON backups) or connect to your Docker/PWA server with offline sync and 1-tap ratings.",
      "how.eyebrow": "3-step workflow",
      "how.title": "From saved link to dinner plan in three steps",
      "how.s1_title": "Save in seconds",
      "how.s1_desc":
        "Paste a Google Maps link or share from your phone. GastroMap extracts address, city, category, and prevents duplicate entries.",
      "how.s2_title": "Organize with friends",
      "how.s2_desc":
        "Keep your Personal Map separate from friend groups invited by QR, group chain branches, and add tags, occasions, or trip lists.",
      "how.s3_title": "Filter, vote & go",
      "how.s3_desc":
        "Combine \"For right now\", distance, rating or group gems, vote or download a PNG card, and launch navigation in Maps or Waze.",
      "deploy.eyebrow": "1-minute deploy",
      "deploy.title": "Run it on your server with Docker Compose",
      "deploy.subtitle":
        "All you need is Docker and PostgreSQL with PostGIS. Save this snippet as docker-compose.yml, set a strong password, and run:",
      "deploy.c1": "✓ Automatic database migrations on startup.",
      "deploy.c2": "✓ First-run /setup wizard to create the admin account and optional demo data.",
      "deploy.c3": "✓ Full JSON database backups and Docker CLI admin password recovery.",
      "deploy.hub_btn": "Image on Docker Hub ↗",
      "deploy.releases_btn": "View Releases ↗",
      "deploy.android_btn": "📱 Download Android App ↗",
      "deploy.env_summary": "⚙️ Show recommended optional .env variables",
      "deploy.env_desc":
        "Useful when running behind a reverse proxy or enabling a tamper-locked public auto-resetting demo:",
      "preview.eyebrow": "Inside the app",
      "preview.title": "A closer look at every mode",
      "preview.subtitle":
        "Switch tabs to preview grouped multi-branch venues, day-by-day trip routes, your Passport, and live group polls.",
      "preview.tab_map": "🗺️ Map & Branches",
      "preview.tab_trips": "🧳 Trips & Explore",
      "preview.tab_stats": "📊 Passport & Wrapped",
      "preview.tab_polls": "🗳️ Polls & Mobile",
      "preview.map_badge": "📍 3 grouped branches",
      "preview.map_desc":
        "Centro · La Zubia · Zona Norte — Shared notes, comments, and favorites synced across all locations.",
      "preview.map_dark_title": "Auto Dark map layer (key-free)",
      "preview.map_dark_note":
        "Choose which branch to focus on Leaflet or click «View all locations» to frame them all.",
      "preview.trips_badge": "Public guide · 3 days",
      "preview.trips_title": "Weekend Food Route in Madrid",
      "preview.trips_export_badge": "Export & routing",
      "preview.trips_export_desc":
        "Sort stops by proximity, check them off locally with zero login, and export the route in seconds.",
      "preview.stats_cities": "Cities",
      "preview.stats_countries": "Countries",
      "preview.stats_visited": "Visited",
      "preview.stats_desc":
        "Geographic passport, friendly group leaderboard, and Wrapped cards ready to share.",
      "preview.stats_rank_title": "🏆 Group leaderboard",
      "preview.polls_badge": "🗳️ Open poll",
      "preview.polls_title": "Where should we eat this Friday?",
      "preview.polls_pwa_badge": "Mobile PWA + Offline",
      "preview.polls_pwa_desc":
        "Send polls to your group WhatsApp, break ties randomly, and vote or rate 1–10 even offline.",
      "compare.eyebrow": "Why GastroMap?",
      "compare.title": "Way beyond scattered Google Maps lists or chat threads",
      "compare.col_feat": "Capability",
      "compare.col_other": "Maps / Notes / Chats",
      "compare.yes": "✓ Included",
      "compare.no": "✕ Not available",
      "compare.r1_label": "Isolated private groups + Personal Map",
      "compare.r1_no": "Mixed lists, hard to moderate",
      "compare.r2_label": "Live polls, Roulette & «For right now»",
      "compare.r3_label": "Zero mandatory API fees or ad tracking",
      "compare.r3_no": "Ad profiling & trackers",
      "compare.r4_label": "Day-by-day Trip Mode + PDF / GPX / KML / ICS",
      "compare.r5_label": "Offline write queue (PWA)",
      "compare.r5_no": "Limited / read-only",
      "compare.r6_label": "100% self-hosted in Docker with JSON backups",
      "compare.r6_no": "Locked to provider cloud",
      "deploy.copy": "Copy YAML",
      "deploy.copied": "Copied ✓",
      "docs.eyebrow": "Documentation center",
      "docs.title": "Read the Guide, README and Changelog",
      "docs.subtitle":
        "Jump straight to the built-in documentation served by the app or browse the official Markdown files on GitHub.",
      "docs.card_docs_title": "Documentation (Docs)",
      "docs.card_docs_desc":
        "Complete manual for end users, group admins, and platform superadministrators.",
      "docs.card_readme_title": "Project README",
      "docs.card_readme_desc":
        "Functional overview, tech architecture, environment variables, and Docker quickstart.",
      "docs.card_changelog_title": "Changelog & releases",
      "docs.card_changelog_desc":
        "Detailed version history covering every feature, refinement, and fix.",
      "docs.open_btn": "Open document ↗",
      "plans.eyebrow": "Transparent & no surprises",
      "plans.title": "Free on your server, flexible on Android",
      "plans.subtitle":
        "The self-hosted Docker edition is always 100% free and ad-free. On Google Play you can use it free with a discreet banner or remove ads with the plan you prefer.",
      "plans.p1_title": "Self-Hosted (Web / Docker)",
      "plans.p1_desc":
        "$0 forever · GPL-3.0. Unlimited groups, live polls, public guides, PWA, and zero ads.",
      "plans.p1_cta": "Deploy for free →",
      "plans.p2_title": "Android App (Free)",
      "plans.p2_desc":
        "Offline Local Mode + connection to your GastroMap server, supported by a discreet banner.",
      "plans.p2_cta": "Download Android ↗",
      "plans.p3_title": "Ad-Free Android",
      "plans.p3_desc":
        "Monthly, annual subscription, or one-time lifetime unlock on Google Play to remove ads and support development.",
      "plans.p3_cta": "View FAQ →",
      "faq.eyebrow": "FAQ",
      "faq.title": "Quick answers before you deploy",
      "faq.q1": "Do I need a paid Google Maps API key?",
      "faq.a1":
        "No. The interactive map uses free tiles (OpenStreetMap, Esri Satellite, and key-free Dark mode) plus free OpenStreetMap/Open Graph lookup. You can optionally add a Google Places API (New) key with monthly quotas.",
      "faq.q2": "Can I use it like a native app on mobile?",
      "faq.a2":
        "Yes. GastroMap works as an installable PWA on iOS and Android (with Web Share Target and offline queue) plus a dual Android mode to keep your Personal Map 100% local on your phone or connect to your own server anytime.",
      "faq.q3": "Will my personal places mix with group places?",
      "faq.a3":
        "Never. Each group and your Personal Map are strictly isolated with their own venues, tags, occasions, and lists, while letting you switch spaces from the header.",
      "faq.q4": "Can I import places I already saved in Google Maps?",
      "faq.a4":
        "Yes. You can import Google Takeout (CSV or GeoJSON), KML, GPX, JSON, or paste WhatsApp/Notes lists and mixed map links at once with preview and automatic deduplication.",
      "faq.q5": "How does multi-branch grouping work?",
      "faq.a5":
        "When adding a matching place or from Data Health, you can group multiple branches into a single card sharing notes and comments while picking which specific location to focus on the map.",
      "faq.q6": "How do the auto-resetting demo and Docker admin password recovery work?",
      "faq.a6":
        "In /admin you can schedule automatic sandbox resets (every 30 min to 24 h) back to the demo showcase with admin/admin and demo/demo. On private servers, reset any lost admin password directly with scripts/reset-admin-password.mjs.",
      "faq.q7": "How do I invite friends to a group if they don't have an account yet?",
      "faq.a7":
        "With a single group invite link (/groups/join/…), your friends can sign up directly—creating their account and Personal Map—and join the group in one step, even when public registration is disabled. By default, each invite link is automatically invalidated after use.",
      "faq.q8": "Can I share lists or trip itineraries with people who don't have an account?",
      "faq.a8":
        "Yes. Toggle any list to Public to generate a read-only guide (/guide/…) with a route map, day-by-day schedule, local checklist, and PDF/ICS exports, or download ready-to-share PNG cards for WhatsApp and Stories.",
      "faq.q9": "How do backups work and what if I delete a place by mistake?",
      "faq.a9":
        "In /admin you can export and restore full JSON backups of the entire database at any time. Every group also includes a 30-day Trash bin to restore deleted venues in one click.",
      "faq.q10": "What about privacy and server requirements for Docker?",
      "faq.a10":
        "GastroMap is 100% self-hosted (Docker + PostgreSQL/PostGIS) with zero ads, telemetry, or tracking. Private notes and ratings stay strictly visible to you, and it runs smoothly on around 512 MB of RAM.",
      "footer.demo": "Live demo",
      "footer.docs": "Docs",
      "footer.readme": "README",
      "footer.changelog": "Changelog",
      "footer.donate": "Donate ♥",
      "nav.live_demo": "Live demo",
      "nav.demo_btn": "Live demo ↗",
      "nav.github_short": "GitHub",
      "hero.cta_demo": "Try Live Demo ↗",
      "live_demo.eyebrow": "Online interactive demo",
      "live_demo.title": "Try GastroMap right now with zero setup",
      "live_demo.subtitle":
        "Open our live demo instance (demo.gastromap.duckdns.org) with preloaded venues and groups. It resets automatically on a schedule so you can test every feature freely.",
      "live_demo.url_label": "Official Live Demo URL",
      "live_demo.open_btn": "Open Live Demo ↗",
      "live_demo.admin_badge": "Superadmin",
      "live_demo.admin_title": "Admin Account",
      "live_demo.admin_desc":
        "Full access to /admin, user & group management, data health, JSON backups, and demo auto-reset.",
      "live_demo.user_badge": "Standard user",
      "live_demo.user_title": "Regular Account",
      "live_demo.user_desc":
        "Explore the Demo Group and your Personal Map, vote on plans, create trip lists, rate spots, and test multi-branch venues.",
      "live_demo.user_label": "Username",
      "live_demo.pass_label": "Password",
      "live_demo.copy": "Copy",
      "live_demo.copied": "Copied ✓!",
      "live_demo.landing_note":
        "Official landing: gastromap.duckdns.org · Live sandbox app: demo.gastromap.duckdns.org/",
      "support.eyebrow": "Independent & free open-source project",
      "support.title": "Support GastroMap development",
      "support.desc":
        "GastroMap is free open-source software (GPL-3.0) with no ads or subscriptions. If it helps you save and pick great food spots with friends, consider buying us a tapa to keep the project going.",
      "support.cta_paypal": "♥ Buy us a tapa (PayPal)",
      "support.cta_star": "⭐ Star on GitHub",
    },
  };

  var currentLang = "es";

  function secureRandomIndex(length) {
    if (length <= 1) return 0;
    if (window.crypto && window.crypto.getRandomValues) {
      var arr = new Uint32Array(1);
      window.crypto.getRandomValues(arr);
      return arr[0] % length;
    }
    return Math.floor((Date.now() / 17) % length);
  }

  function applyTheme(theme) {
    var isDark = theme === "dark";
    if (isDark) {
      document.documentElement.setAttribute("data-theme", "dark");
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
    var icon = document.getElementById("theme-icon");
    if (icon) icon.textContent = isDark ? "☀️" : "🌙";
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", isDark ? "#0b1120" : "#f8f9ff");
    try {
      localStorage.setItem("gastromap_landing_theme", theme);
    } catch {
      /* Ignorar si localStorage no está disponible */
    }
  }

  function syncDocLinks() {
    var isUnderLandingRoute =
      (window.location.protocol === "http:" || window.location.protocol === "https:") &&
      window.location.pathname.indexOf("/landing") === 0;
    var basePath = isUnderLandingRoute ? "/landing/docs.html" : "docs.html";
    document.querySelectorAll("[data-doc-link]").forEach(function (anchor) {
      var kind = anchor.getAttribute("data-doc-link");
      if (!kind) return;
      anchor.setAttribute("href", basePath + "?tab=" + kind + "&lang=" + currentLang);
      anchor.removeAttribute("target");
      anchor.removeAttribute("rel");
    });
  }

  function applyLanguage(lang) {
    currentLang = lang === "en" ? "en" : "es";
    var dict = TRANSLATIONS[currentLang];
    document.documentElement.lang = currentLang;

    if (dict["page.title"]) {
      document.title = dict["page.title"];
    }
    var descMeta = document.querySelector('meta[name="description"]');
    if (descMeta && dict["page.desc"]) {
      descMeta.setAttribute("content", dict["page.desc"]);
    }

    var nodes = document.querySelectorAll("[data-i18n]");
    nodes.forEach(function (el) {
      var key = el.getAttribute("data-i18n");
      if (key && dict[key]) {
        el.textContent = dict[key];
      }
    });

    var ariaNodes = document.querySelectorAll("[data-i18n-aria]");
    ariaNodes.forEach(function (el) {
      var key = el.getAttribute("data-i18n-aria");
      if (key && dict[key]) {
        el.setAttribute("aria-label", dict[key]);
      }
    });

    var langLabel = document.getElementById("lang-label");
    if (langLabel) {
      langLabel.textContent = currentLang === "es" ? "EN" : "ES";
    }

    syncDocLinks();
    syncInteractiveButtonLabels();

    var banner = document.getElementById("demo-banner");
    var bannerText = document.getElementById("demo-banner-text");
    if (banner && bannerText && !banner.hidden && banner.dataset.chosenTitle) {
      bannerText.textContent = dict["demo.random_pick"] + " " + banner.dataset.chosenTitle;
    }
  }

  function syncInteractiveButtonLabels() {
    var dict = TRANSLATIONS[currentLang];
    document.querySelectorAll(".fav-btn").forEach(function (btn) {
      var active = btn.classList.contains("active");
      btn.textContent = active ? dict["demo.action_fav"] : dict["demo.action_fav_off"];
    });
    document.querySelectorAll(".visited-btn").forEach(function (btn) {
      var active = btn.classList.contains("active");
      btn.textContent = active ? dict["demo.action_visited"] : dict["demo.action_pending"];
    });
  }

  function highlightPlace(placeId) {
    document.querySelectorAll(".place-card, .map-pin").forEach(function (el) {
      var match = el.getAttribute("data-place-id") === placeId;
      el.classList.toggle("highlighted", match && el.classList.contains("place-card"));
      el.classList.toggle("active", match && el.classList.contains("map-pin"));
    });
  }

  function clearHighlight() {
    document.querySelectorAll(".place-card, .map-pin").forEach(function (el) {
      el.classList.remove("highlighted", "active");
    });
  }

  function filterDemo(filter) {
    var cards = document.querySelectorAll("#demo-cards .place-card");
    var visibleCount = 0;

    cards.forEach(function (card) {
      var tags = (card.getAttribute("data-tags") || "").split(" ");
      var discover = card.getAttribute("data-discover") === "true";
      var show =
        filter === "all" ||
        (filter === "discover" && discover) ||
        tags.indexOf(filter) !== -1;

      card.hidden = !show;
      var id = card.getAttribute("data-place-id");
      var pin = document.querySelector('.map-pin[data-place-id="' + id + '"]');
      if (pin) pin.hidden = !show;
      if (show) visibleCount++;
    });

    var countBadge = document.getElementById("demo-count");
    if (countBadge) countBadge.textContent = String(visibleCount);
  }

  document.addEventListener("DOMContentLoaded", function () {
    /* Inicializar tema, idioma por query (?lang=en) y listeners de cabecera */
    var urlLang = new URLSearchParams(window.location.search).get("lang");
    if (urlLang === "en" || urlLang === "es") {
      applyLanguage(urlLang);
    }
    var initialTheme =
      document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    applyTheme(initialTheme);
    syncDocLinks();

    var themeToggle = document.getElementById("theme-toggle");
    if (themeToggle) {
      themeToggle.addEventListener("click", function () {
        var isDark = document.documentElement.getAttribute("data-theme") === "dark";
        applyTheme(isDark ? "light" : "dark");
      });
    }

    var langToggle = document.getElementById("lang-toggle");
    if (langToggle) {
      langToggle.addEventListener("click", function () {
        applyLanguage(currentLang === "es" ? "en" : "es");
      });
    }

    var menuToggle = document.getElementById("menu-toggle");
    var mobileMenu = document.getElementById("mobile-menu");
    var menuIcon = document.getElementById("menu-icon");
    if (menuToggle && mobileMenu) {
      menuToggle.addEventListener("click", function () {
        var expanded = menuToggle.getAttribute("aria-expanded") === "true";
        menuToggle.setAttribute("aria-expanded", String(!expanded));
        mobileMenu.hidden = expanded;
        if (menuIcon) menuIcon.textContent = expanded ? "☰" : "✕";
      });
      mobileMenu.querySelectorAll("a").forEach(function (link) {
        link.addEventListener("click", function () {
          menuToggle.setAttribute("aria-expanded", "false");
          mobileMenu.hidden = true;
          if (menuIcon) menuIcon.textContent = "☰";
        });
      });
    }

    /* Filtros de demostración en el Hero */
    document.querySelectorAll(".demo-chips .chip").forEach(function (chip) {
      chip.addEventListener("click", function () {
        document.querySelectorAll(".demo-chips .chip").forEach(function (c) {
          c.classList.remove("active");
        });
        chip.classList.add("active");
        clearHighlight();
        filterDemo(chip.getAttribute("data-filter") || "all");
      });
    });

    /* Sincronización tarjeta <-> mapa */
    document.querySelectorAll("#demo-cards .place-card, .demo-map .map-pin").forEach(function (el) {
      var id = el.getAttribute("data-place-id");
      if (!id) return;
      el.addEventListener("mouseenter", function () {
        highlightPlace(id);
      });
      el.addEventListener("mouseleave", clearHighlight);
      el.addEventListener("click", function () {
        highlightPlace(id);
      });
    });

    /* Alternar favorito / visitado en las tarjetas de ejemplo */
    document.querySelectorAll(".fav-btn, .visited-btn").forEach(function (btn) {
      btn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        var next = !btn.classList.contains("active");
        btn.classList.toggle("active", next);
        btn.setAttribute("aria-pressed", String(next));
        syncInteractiveButtonLabels();
      });
    });

    /* Botón aleatorio "¿Dónde vamos hoy?" */
    var randomBtn = document.getElementById("demo-random-btn");
    var demoBanner = document.getElementById("demo-banner");
    var demoBannerText = document.getElementById("demo-banner-text");
    var demoBannerClose = document.getElementById("demo-banner-close");
    if (randomBtn && demoBanner && demoBannerText) {
      randomBtn.addEventListener("click", function () {
        var visibleCards = Array.from(
          document.querySelectorAll("#demo-cards .place-card")
        ).filter(function (c) {
          return !c.hidden;
        });
        if (visibleCards.length === 0) return;
        var chosen = visibleCards[secureRandomIndex(visibleCards.length)];
        var chosenId = chosen.getAttribute("data-place-id");
        var chosenTitle = chosen.querySelector("h3");
        var titleStr = chosenTitle ? chosenTitle.textContent : "";
        if (chosenId) highlightPlace(chosenId);
        var prefix = TRANSLATIONS[currentLang]["demo.random_pick"];
        demoBanner.dataset.chosenTitle = titleStr;
        demoBannerText.textContent = prefix + " " + titleStr;
        demoBanner.hidden = false;
      });
    }
    if (demoBannerClose && demoBanner) {
      demoBannerClose.addEventListener("click", function () {
        demoBanner.hidden = true;
      });
    }

    /* Copiar docker-compose.yml */
    var copyBtn = document.getElementById("copy-compose-btn");
    var copyLabel = document.getElementById("copy-compose-label");
    var composeCode = document.getElementById("compose-code");
    if (copyBtn && copyLabel && composeCode) {
      copyBtn.addEventListener("click", function () {
        var text = composeCode.textContent || "";
        var showCopied = function () {
          copyLabel.textContent = TRANSLATIONS[currentLang]["deploy.copied"];
          setTimeout(function () {
            copyLabel.textContent = TRANSLATIONS[currentLang]["deploy.copy"];
          }, 2000);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(showCopied).catch(function () { });
        }
      });
    }

    /* Botones rápidos de copiado (credenciales demo) */
    document.querySelectorAll("[data-copy-text]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var value = btn.getAttribute("data-copy-text");
        if (!value || !navigator.clipboard || !navigator.clipboard.writeText) return;
        navigator.clipboard
          .writeText(value)
          .then(function () {
            btn.textContent = TRANSLATIONS[currentLang]["live_demo.copied"];
            setTimeout(function () {
              btn.textContent = TRANSLATIONS[currentLang]["live_demo.copy"];
            }, 1800);
          })
          .catch(function () { });
      });
    });

    /* Acordeón FAQ */
    document.querySelectorAll(".faq-trigger").forEach(function (trigger) {
      trigger.addEventListener("click", function () {
        var expanded = trigger.getAttribute("aria-expanded") === "true";
        var panelId = trigger.getAttribute("aria-controls");
        var panel = panelId ? document.getElementById(panelId) : null;
        trigger.setAttribute("aria-expanded", String(!expanded));
        if (panel) panel.hidden = expanded;
      });
    });

    /* Pestañas de vista previa (#preview) */
    var previewTabs = document.querySelectorAll(".preview-tab");
    var previewPanels = document.querySelectorAll(".preview-panel");
    previewTabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        var target = tab.getAttribute("data-preview-tab");
        previewTabs.forEach(function (t) {
          var active = t === tab;
          t.classList.toggle("active", active);
          t.setAttribute("aria-selected", String(active));
        });
        previewPanels.forEach(function (panel) {
          var match = panel.getAttribute("data-preview-panel") === target;
          panel.classList.toggle("active", match);
          panel.hidden = !match;
        });
      });
    });

    /* Scroll-spy en enlaces de navegación */
    var navAnchorLinks = document.querySelectorAll('.nav-links a[href^="#"], .mobile-link[href^="#"]');
    var spySections = Array.from(document.querySelectorAll("main section[id]"));
    var updateScrollSpy = function () {
      if (spySections.length === 0) return;
      var scrollPos = (window.scrollY || 0) + 140;
      var currentId = "";
      spySections.forEach(function (sec) {
        if (sec.offsetTop <= scrollPos) {
          currentId = sec.id;
        }
      });
      navAnchorLinks.forEach(function (link) {
        link.classList.toggle("active", link.getAttribute("href") === "#" + currentId);
      });
    };
    window.addEventListener("scroll", updateScrollSpy, { passive: true });
    updateScrollSpy();

    /* Botón flotante Volver arriba y barra de progreso */
    var backToTopBtn = document.getElementById("back-to-top");
    var scrollProgressBar = document.getElementById("scroll-progress");
    var handleScrollVisuals = function () {
      var scrollTop = window.scrollY || 0;
      if (backToTopBtn) {
        backToTopBtn.hidden = scrollTop < 360;
      }
      if (scrollProgressBar) {
        var docHeight = document.documentElement.scrollHeight - window.innerHeight;
        var pct = docHeight > 0 ? Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)) : 0;
        scrollProgressBar.style.width = pct.toFixed(1) + "%";
      }
    };
    window.addEventListener("scroll", handleScrollVisuals, { passive: true });
    handleScrollVisuals();
    if (backToTopBtn) {
      backToTopBtn.addEventListener("click", function () {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    /* Efecto spotlight radial en tarjetas al mover el ratón */
    var reducedMotion =
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reducedMotion) {
      document.querySelectorAll(".feature-card, .step-card, .doc-card").forEach(function (card) {
        card.addEventListener("mousemove", function (ev) {
          var rect = card.getBoundingClientRect();
          card.style.setProperty("--mx", ev.clientX - rect.left + "px");
          card.style.setProperty("--my", ev.clientY - rect.top + "px");
        });
      });

      document.querySelectorAll(".cards-grid, .steps-grid, .docs-grid").forEach(function (grid) {
        Array.from(grid.querySelectorAll(".reveal")).forEach(function (el, idx) {
          el.style.transitionDelay = Math.min(idx * 55, 330) + "ms";
        });
      });
    }

    /* Animación al hacer scroll */
    var revealEls = document.querySelectorAll(".reveal");
    if ("IntersectionObserver" in window) {
      var observer = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              observer.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.05, rootMargin: "0px 0px 140px 0px" }
      );
      revealEls.forEach(function (el) {
        observer.observe(el);
      });
      window.addEventListener("hashchange", function () {
        revealEls.forEach(function (el) {
          var rect = el.getBoundingClientRect();
          if (rect.top < window.innerHeight + 160) {
            el.classList.add("is-visible");
          }
        });
      });
    } else {
      revealEls.forEach(function (el) {
        el.classList.add("is-visible");
      });
    }
  });
})();
