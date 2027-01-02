(function () {
  "use strict";

  var TRANSLATIONS = {
    es: {
      "nav.modes": "Modos",
      "nav.sharing": "Compartir",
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
      "hero.badge": "v0.9.15 · Para ti o para tu grupo",
      "hero.title": "Tu mapa personal de restaurantes, sin depender de nadie.",
      "hero.subtitle":
        "Guarda en segundos los sitios que te recomiendan, compártelos sin obligar a nadie a registrarse y decide con tu grupo dónde ir hoy. Tus datos viven en tu móvil o en tu propio servidor.",
      "hero.cta_android_primary": "Usarla en mi móvil",
      "hero.cta_demo": "Ver demo sin registrarte ↗",
      "hero.cta_deploy": "Montarla para mi grupo",
      "hero.cta_viewer": "Visor de listas",
      "hero.cta_github": "GitHub ↗",
      "hero.cta_docker": "Docker Hub",
      "hero.cta_android": "📱 App Android ↗",
      "hero.footnote":
        "Tus datos viven en tu móvil o en tu propio servidor. Sin cuentas obligatorias ni venta de datos.",
      "modes.eyebrow": "Elige cómo usarla",
      "modes.title": "Dos formas de usar GastroMap",
      "modes.subtitle":
        "Empieza en segundos desde tu móvil sin configurar nada, o da el salto a tu propio servidor cuando quieras compartir con amigos.",
      "modes.local_badge": "Uso individual · Gratis",
      "modes.local_title": "📱 Mapa Personal (App Android)",
      "modes.local_desc":
        "100 % en tu móvil, sin registros ni servidores. Guarda tus restaurantes favoritos, crea listas privadas y llévalas siempre contigo.",
      "modes.local_li1": "Funciona sin conexión y sin crear cuenta",
      "modes.local_li2": "Listas privadas y notas propias",
      "modes.local_li3": "Comparte con un enlace, imagen Story o archivo .gastromap",
      "modes.local_li4": "Gratis y sin anuncios en tu móvil",
      "modes.local_cta": "Descargar en Google Play ↗",
      "modes.server_badge": "Comunidad · Sin anuncios",
      "modes.server_title": "🐳 En Grupo (Self-Hosted / Docker)",
      "modes.server_desc":
        "Instala GastroMap en tu servidor con Docker, invita a amigos y organiza escapadas, votaciones y guías públicas con control total.",
      "modes.server_li1": "Grupos privados aislados e invitaciones en un clic",
      "modes.server_li2": "Votaciones en vivo, comentarios y platos recomendados",
      "modes.server_li3": "Guías públicas con mapa interactivo y QR",
      "modes.server_li4": "Gratis y sin anuncios para siempre en tu servidor",
      "modes.server_cta": "Montar tu servidor",
      "modes.compare_title": "Android normal vs. Versión autohospedada",
      "modes.compare_subtitle": "Lo esencial frente a frente para elegir sin dudas.",
      "modes.th_feature": "Función",
      "modes.th_android": "📱 Android (Modo local)",
      "modes.th_server": "🐳 Autohospedada (Docker)",
      "modes.r1_label": "Cuenta o registro",
      "modes.r1_a": "No hace falta",
      "modes.r1_s": "Sí (usuarios propios e invitaciones)",
      "modes.r2_label": "Dónde viven tus datos",
      "modes.r2_a": "Solo en tu móvil",
      "modes.r2_s": "En tu servidor o hosting privado",
      "modes.r3_label": "Funciona sin conexión",
      "modes.r3_a": "Sí, 100 % offline",
      "modes.r3_s": "Con caché y packs de viaje",
      "modes.r4_label": "Votaciones / encuestas y grupos privados",
      "modes.r4_a": "Solo en Docker",
      "modes.r4_s": "Sí, en vivo y aislados",
      "modes.r5_label": "Comentarios y platos recomendados",
      "modes.r5_a": "Notas privadas propias",
      "modes.r5_s": "Colaborativos con tu grupo",
      "modes.r6_label": "Compartir listas",
      "modes.r6_a": "Enlace web, Story PNG y .gastromap",
      "modes.r6_s": "Todo lo anterior + guías públicas (/guide/…)",
      "modes.r7_label": "Anuncios y precio",
      "modes.r7_a": "Gratis y sin anuncios",
      "modes.r7_s": "Gratis y sin anuncios para siempre",
      "modes.r8_label": "Puesta en marcha",
      "modes.r8_a": "Instalar y listo",
      "modes.r8_s": "5 min con Docker",
      "sharing.eyebrow": "Comparte sin fricción",
      "sharing.title": "Cómo funciona compartir listas",
      "sharing.subtitle":
        "Envía tus recomendaciones a cualquiera en segundos, aunque no tenga instalada la aplicación ni cuenta.",
      "sharing.link_title": "Enlace directo (Visor web)",
      "sharing.link_desc":
        "Tus amigos abren la lista y el mapa interactivo en el navegador sin instalar nada ni registrarse.",
      "sharing.link_cta": "Probar visor de listas →",
      "sharing.story_title": "Imagen formato Story",
      "sharing.story_desc":
        "Genera en un toque una imagen vertical lista para Instagram Stories o WhatsApp con tu top de sitios y un QR.",
      "sharing.file_title": "Archivo .gastromap",
      "sharing.file_desc":
        "Exporta e importa listas completas en un único archivo, ideal para creadores de contenido de nicho y copias locales.",
      "shots.eyebrow": "En acción",
      "shots.title": "Así se ve GastroMap por dentro",
      "shots.subtitle":
        "Interfaz limpia en modo claro y oscuro, torneos para decidir en grupo y tu resumen anual listo para compartir.",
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
      "highlights.pwa": "App Android Dual (Local + Servidor)",
      "highlights.spaces": "Mapa Personal y Grupos aislados",
      "highlights.i18n": "Multi-idioma (ES / EN)",
      "features.eyebrow": "Todo lo que incluye",
      "features.title": "Diseñado para guardar rápido y decidir en equipo",
      "features.subtitle":
        "Desde que compartes un enlace en el móvil hasta que votáis en el grupo o planificáis una ruta de viaje por días.",
      "features.f1_title": "Alta ultrarrápida sin API Key",
      "features.f1_desc":
        "Autocompletado combinado Photon + Nominatim desde el nombre del sitio (sin API de Google), enlaces de Google/Apple Maps, WhatsApp, Instagram o TikTok, bandeja «Por completar» e importación Takeout sin duplicados.",
      "features.f2_title": "Mapa Leaflet sin API key y oscuro",
      "features.f2_desc":
        "Teselas gratuitas OpenStreetMap, Satélite Esri y capa Oscura sincronizada con el tema. Búsqueda en zona, radio sin GPS, clustering y múltiples sedes.",
      "features.f3_title": "Grupos privados y Mapa Personal",
      "features.f3_desc":
        "Espacios aislados con invitación única de un solo uso (registro y acceso en un paso), notas privadas, comentarios y panel propio de grupo.",
      "features.f4_title": "Filtros inteligentes y búsqueda ✦ IA",
      "features.f4_desc":
        "Combina «Por descubrir», «Quiero ir», Favoritos, platos «Qué pedir», comentarios mínimos, «Para ahora» o «💎 Joyas del grupo». Activa IA opcional (BYOK) para buscar en lenguaje natural (incl. «cerca de mí» y barrios) con control de gasto.",
      "features.f5_title": "«¿Dónde vamos?» en segundos",
      "features.f5_desc":
        "Menú unificado por intención: Asistente guiado, Ruleta, Torneo 1 vs 1, Plan completo, Comparador, encuestas en vivo con el grupo y ordenación inteligente «Para ti».",
      "features.f6_title": "Listas, Viajes y Tarjetas Open Graph",
      "features.f6_desc":
        "Rutas por días ordenadas por cercanía, autolistas dinámicas, exportación PDF/GPX/KML/ICS, previsualizaciones ricas en WhatsApp/Telegram y directorio Explorar.",
      "features.f7_title": "Pasaporte, «Wrapped» y PNG",
      "features.f7_desc":
        "Ciudades conquistadas, ranking amistoso, resumen anual interactivo y descarga de tarjetas PNG listas para compartir en WhatsApp o Stories.",
      "features.f8_title": "App Android Dual (Offline y Servidor)",
      "features.f8_desc":
        "Hojas inferiores con arrastre táctil en móvil y Modo Local 100 % offline con panel Administrar (Salud, Papelera, copias JSON y APIs e IA opcionales con Google Places New). O conéctate a tu servidor Docker sin salir de la app.",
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
      "preview.polls_badge": "🗳️ Encuesta abierta · Solo Docker",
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
      "compare.r5_label": "App Android offline + copias JSON compartibles",
      "compare.r5_no": "Limitado / requiere conexión",
      "compare.r6_label": "100 % autohospedado en Docker con backups JSON",
      "compare.r6_no": "Dependiente de la nube del proveedor",
      "deploy.copy": "Copiar YAML",
      "deploy.copied": "¡Copiado ✓!",
      "deploy.managed_badge": "Servicio de pago",
      "deploy.managed_title": "¿Necesitas montar GastroMap en tu servidor o soporte?",
      "deploy.managed_desc":
        "El software es 100 % gratuito y open-source. Si prefieres que me encargue de todo —Docker, dominio/HTTPS, copias automáticas, IA y mantenimiento—, es un servicio de pago: escríbeme y lo organizamos.",
      "deploy.managed_email_btn": "✉️ Enviar correo",
      "deploy.managed_telegram_btn": "💬 Telegram @alebupal ↗",
      "docs.eyebrow": "Centro de documentación",
      "docs.title": "Toda la documentación en un solo lugar",
      "docs.subtitle":
        "Accede directamente a todas las guías, políticas y registros oficiales en español o inglés.",
      "docs.card_docs_title": "Documentación",
      "docs.card_docs_desc": "Manual de uso y administración",
      "docs.card_readme_title": "Resumen",
      "docs.card_readme_desc": "Visión general y despliegue rápido",
      "docs.card_changelog_title": "Cambios",
      "docs.card_changelog_desc": "Historial de versiones y novedades",
      "docs.card_sponsors_title": "Apoyar",
      "docs.card_sponsors_desc": "Patrocinadores y cómo colaborar",
      "docs.card_self_hosting_title": "Self-Hosting",
      "docs.card_self_hosting_desc": "Docker, proxies y copias de seguridad",
      "docs.card_privacy_title": "Privacidad",
      "docs.card_privacy_desc": "Conexiones externas y tus datos",
      "docs.card_security_title": "Seguridad",
      "docs.card_security_desc": "Medidas y reporte de fallos",
      "docs.card_contributing_title": "Contribuir",
      "docs.card_contributing_desc": "Licencias y guía para colaborar",
      "docs.open_btn": "Abrir documento ↗",
      "plans.eyebrow": "Transparente y sin sorpresas",
      "plans.title": "Gratis en tu servidor y en Android",
      "plans.subtitle":
        "Tanto la versión autohospedada en Docker como la app Android son actualmente 100 % gratuitas y sin anuncios.",
      "plans.p1_title": "Self-Hosted (Web / Docker)",
      "plans.p1_desc":
        "0 € para siempre · GPL-3.0. Grupos ilimitados, encuestas, platos «Qué pedir», guías públicas y cero publicidad.",
      "plans.p1_cta": "Desplegar gratis →",
      "plans.p2_title": "App Android (Gratis)",
      "plans.p2_desc":
        "Modo Local 100 % offline sin API Key + mapas nativos + conexión a tu servidor GastroMap, sin anuncios ni compras integradas.",
      "plans.p2_cta": "Descargar Android ↗",
      "plans.p3_title": "Proyecto independiente",
      "plans.p3_desc":
        "Sin anuncios ni suscripciones obligatorias. Si te resulta útil, puedes consultar las dudas frecuentes o apoyar el proyecto.",
      "plans.p3_cta": "Ver preguntas frecuentes →",
      "faq.eyebrow": "Preguntas frecuentes",
      "faq.title": "Dudas rápidas antes de empezar",
      "faq.q1": "¿Necesito una API key de pago de Google Maps?",
      "faq.a1":
        "No. El mapa interactivo usa teselas gratuitas (OpenStreetMap, Satélite Esri y modo oscuro sin clave), autocompletado combinado Photon + Nominatim y resolución gratuita de enlaces cortos (maps.app.goo.gl). Opcionalmente puedes añadir Google Places API (New) o tu propia clave de IA (Gemini, OpenAI, Groq, OpenRouter u Ollama) tanto en servidor como en Android Modo Local.",
      "faq.q2": "¿Cómo comparto una lista sin que mis amigos instalen la app?",
      "faq.a2":
        "Puedes generar un enlace directo al visor web (view.html) que abre la lista con mapa, categorías y etiquetas en cualquier navegador (e incluye botón para importarla en la app), una imagen vertical formato Story (1080×1920) con QR opcional para Instagram o WhatsApp, un PDF editorial o un archivo .gastromap.",
      "faq.q3": "¿Pierdo mis sitios si cambio de móvil o borro la app en Modo Local?",
      "faq.a3":
        "En Modo Local todos tus datos viven únicamente en tu móvil (sin cuentas ni servidor). La app te recuerda guardar una copia .json periódicamente y te permite exportarla o importarla desde «Importar / Exportar» o el panel «Administrar» para pasarla a otro móvil o a tu servidor cuando quieras.",
      "faq.q4": "¿Por qué los grupos y votaciones solo están en el servidor?",
      "faq.a4":
        "El Modo Local no usa ningún servidor externo para proteger tu privacidad y funcionar 100 % offline. Si conectas la app Android a tu propio servidor GastroMap, desbloqueas grupos privados, invitaciones, encuestas en vivo y guías públicas (/guide/…).",
      "faq.q5": "¿Puedo importar mis sitios guardados de Google Maps?",
      "faq.a5":
        "Sí. En Android puedes usar el botón «Compartir» directamente desde Google Maps hacia GastroMap. Además, tanto en la app como en la web puedes importar Google Takeout (CSV/GeoJSON), KML, GPX, JSON o pegar enlaces y listas de WhatsApp evitando duplicados.",
      "faq.q6": "¿Tiene anuncios o algún coste?",
      "faq.a6":
        "Tanto la versión web/Docker (software libre GPL-3.0) como la app Android son actualmente 100 % gratuitas, sin anuncios y sin suscripciones ni compras integradas.",
      "faq.q7": "¿Qué requisitos necesita mi servidor Docker (funciona en Raspberry Pi)?",
      "faq.a7":
        "Las imágenes Docker oficiales son multi-arquitectura (linux/amd64 y linux/arm64), por lo que funcionan sin problemas en VPS, NAS o Raspberry Pi. Usa PostgreSQL con PostGIS, sin telemetría, copias completas en JSON, papelera de 30 días y rinde con soltura desde unos 512 MB de RAM.",
      "footer.viewer": "Visor de listas",
      "footer.demo": "Demo en vivo",
      "footer.docs": "Documentación",
      "footer.readme": "Resumen",
      "footer.changelog": "Cambios",
      "footer.privacy": "Privacidad",
      "footer.terms": "Términos",
      "footer.donate": "Donar ♥",
      "support.eyebrow": "Proyecto independiente y gratuito",
      "support.title": "Apoya el desarrollo de GastroMap",
      "support.desc":
        "La versión web y Docker de GastroMap es software libre (GPL-3.0), 100 % sin anuncios ni suscripciones. Si te ayuda a descubrir y organizar sitios con tu gente, puedes apoyar el proyecto con una donación o con la app Android.",
      "support.cta_paypal": "♥ Invítanos a una tapa (PayPal)",
      "support.cta_star": "⭐ Dar estrella en GitHub",
    },
    en: {
      "nav.modes": "Modes",
      "nav.sharing": "Sharing",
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
      "hero.badge": "v0.9.15 · For you or your group",
      "hero.title": "Your personal restaurant map, with zero lock-in.",
      "hero.subtitle":
        "Save recommended spots in seconds, share them without forcing anyone to sign up, and decide with your group where to go today. Your data lives on your phone or your own server.",
      "hero.cta_android_primary": "Use it on my phone",
      "hero.cta_deploy": "Set it up for my group",
      "hero.cta_viewer": "List viewer",
      "hero.cta_github": "GitHub ↗",
      "hero.cta_docker": "Docker Hub",
      "hero.cta_android": "📱 Android App ↗",
      "hero.footnote":
        "Your data lives on your phone or your own server. No mandatory accounts, no data selling.",
      "modes.eyebrow": "Pick how you use it",
      "modes.title": "Two ways to use GastroMap",
      "modes.subtitle":
        "Start in seconds on your phone with zero setup, or move to your own server whenever you want to share with friends.",
      "modes.local_badge": "Personal use · Free",
      "modes.local_title": "📱 Personal Map (Android App)",
      "modes.local_desc":
        "100% on your phone, no sign-ups or servers. Save your favorite spots, organize private lists, and carry them everywhere.",
      "modes.local_li1": "Works offline without creating an account",
      "modes.local_li2": "Private lists and personal notes",
      "modes.local_li3": "Share via link, Story image, or .gastromap file",
      "modes.local_li4": "Free and ad-free on your phone",
      "modes.local_cta": "Get it on Google Play ↗",
      "modes.server_badge": "Community · Ad-free",
      "modes.server_title": "🐳 Group Mode (Self-Hosted / Docker)",
      "modes.server_desc":
        "Host GastroMap on your server with Docker, invite friends, and run trips, polls, and public guides under your own rules.",
      "modes.server_li1": "Isolated private groups with one-click invites",
      "modes.server_li2": "Live polls, comments, and recommended dishes",
      "modes.server_li3": "Public guides with interactive maps and QR codes",
      "modes.server_li4": "Free and ad-free forever on your own server",
      "modes.server_cta": "Set up your server",
      "modes.compare_title": "Standard Android vs. Self-Hosted",
      "modes.compare_subtitle": "Key differences side by side to pick the right fit.",
      "modes.th_feature": "Feature",
      "modes.th_android": "📱 Android (Local mode)",
      "modes.th_server": "🐳 Self-Hosted (Docker)",
      "modes.r1_label": "Account or sign-up",
      "modes.r1_a": "Not required",
      "modes.r1_s": "Yes (own users & invite links)",
      "modes.r2_label": "Where your data lives",
      "modes.r2_a": "Only on your phone",
      "modes.r2_s": "On your server or private host",
      "modes.r3_label": "Works offline",
      "modes.r3_a": "Yes, 100% offline",
      "modes.r3_s": "With cache & trip packs",
      "modes.r4_label": "Polls / voting & private groups",
      "modes.r4_a": "Docker only",
      "modes.r4_s": "Yes, live and isolated",
      "modes.r5_label": "Comments & recommended dishes",
      "modes.r5_a": "Personal private notes",
      "modes.r5_s": "Collaborative with your group",
      "modes.r6_label": "List sharing",
      "modes.r6_a": "Web link, Story PNG & .gastromap",
      "modes.r6_s": "All of the above + public guides (/guide/…)",
      "modes.r7_label": "Ads & pricing",
      "modes.r7_a": "Free and ad-free",
      "modes.r7_s": "Free and ad-free forever",
      "modes.r8_label": "Setup",
      "modes.r8_a": "Install and go",
      "modes.r8_s": "5 min with Docker",
      "sharing.eyebrow": "Share effortlessly",
      "sharing.title": "How list sharing works",
      "sharing.subtitle":
        "Send your recommendations to anyone in seconds, even if they don't have the app or an account.",
      "sharing.link_title": "Direct link (Web viewer)",
      "sharing.link_desc":
        "Your friends open the list and interactive map in any browser without installing or signing up.",
      "sharing.link_cta": "Try list viewer →",
      "sharing.story_title": "Story-ready image",
      "sharing.story_desc":
        "Generate a vertical image ready for Instagram Stories or WhatsApp featuring your top spots and a QR code.",
      "sharing.file_title": ".gastromap file",
      "sharing.file_desc":
        "Export and import complete lists in a single portable file, ideal for niche creators and local backups.",
      "shots.eyebrow": "In action",
      "shots.title": "Inside GastroMap",
      "shots.subtitle":
        "Clean light and dark modes, head-to-head tournaments for groups, and your yearly summary card ready to share.",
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
      "highlights.pwa": "Dual Android App (Local + Server)",
      "highlights.spaces": "Personal Map & isolated Groups",
      "highlights.i18n": "Multi-language (ES / EN)",
      "features.eyebrow": "Everything included",
      "features.title": "Built to save fast and decide together",
      "features.subtitle":
        "From sharing a link on your phone to voting in a friend group or planning a multi-day food itinerary.",
      "features.f1_title": "Ultra-fast capture, no API key",
      "features.f1_desc":
        "Merged Photon + Nominatim autocomplete right from the place name (no Google API), Google/Apple Maps links, WhatsApp, Instagram or TikTok capture, “To complete” inbox, and duplicate-free Takeout import.",
      "features.f2_title": "Key-free Leaflet map & Dark mode",
      "features.f2_desc":
        "Free OpenStreetMap, Esri Satellite, and theme-synced Dark tiles. Viewport search, radius pin without GPS, clustering, and multi-branch support.",
      "features.f3_title": "Private groups & Personal Map",
      "features.f3_desc":
        "Strictly isolated spaces with single-use invite links (signup & join in one step), private notes, comments, and dedicated group admin.",
      "features.f4_title": "Smart filters & ✦ AI search",
      "features.f4_desc":
        "Combine “To discover”, “Want to go”, Favorites, “What to order” dishes, minimum comments, “For right now”, or “💎 Group gems”. Enable optional BYOK AI for natural-language search (incl. “near me” & districts) with cost tracking.",
      "features.f5_title": "“Where to go?” in seconds",
      "features.f5_desc":
        "Unified intent menu: Guided wizard, Wheel, 1v1 Tournament, Full plan, Comparator, live group polls, and smart “For you” ranking.",
      "features.f6_title": "Lists, Trips & Open Graph Cards",
      "features.f6_desc":
        "Day-by-day itineraries sorted by proximity, dynamic auto-lists, PDF/GPX/KML/ICS exports, rich WhatsApp/Telegram previews, and the Explore directory.",
      "features.f7_title": "Passport, Wrapped & PNG cards",
      "features.f7_desc":
        "Track conquered cities, friendly group leaderboards, interactive annual Wrapped, and downloadable PNG cards for WhatsApp or Stories.",
      "features.f8_title": "Dual Android App (Offline & Server)",
      "features.f8_desc":
        "Drag-to-close mobile bottom-sheets and 100% offline Local Mode with Manage panel (Health, Trash, JSON restore, and optional APIs & AI incl. Google Places New). Or connect to your Docker server directly inside the app.",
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
      "preview.polls_badge": "🗳️ Open poll · Docker only",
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
      "compare.r5_label": "Offline Android app + shareable JSON backups",
      "compare.r5_no": "Limited / requires connection",
      "compare.r6_label": "100% self-hosted in Docker with JSON backups",
      "compare.r6_no": "Locked to provider cloud",
      "deploy.copy": "Copy YAML",
      "deploy.copied": "Copied ✓",
      "deploy.managed_badge": "Paid service",
      "deploy.managed_title": "Need GastroMap set up on your server or ongoing support?",
      "deploy.managed_desc":
        "The software is 100% free and open-source. If you prefer me to handle everything — Docker, domain/HTTPS, automated backups, AI, and maintenance — this is a paid service: reach out and we'll get it set up.",
      "deploy.managed_email_btn": "✉️ Send email",
      "deploy.managed_telegram_btn": "💬 Telegram @alebupal ↗",
      "docs.eyebrow": "Documentation center",
      "docs.title": "All documentation in one place",
      "docs.subtitle":
        "Jump straight to every official guide, policy, and changelog in English or Spanish.",
      "docs.card_docs_title": "Documentation",
      "docs.card_docs_desc": "User & admin manual",
      "docs.card_readme_title": "README",
      "docs.card_readme_desc": "Overview & quick setup",
      "docs.card_changelog_title": "Changelog",
      "docs.card_changelog_desc": "Version history & releases",
      "docs.card_sponsors_title": "Sponsors",
      "docs.card_sponsors_desc": "Supporters & how to help",
      "docs.card_self_hosting_title": "Self-Hosting",
      "docs.card_self_hosting_desc": "Docker, proxies & backups",
      "docs.card_privacy_title": "Privacy",
      "docs.card_privacy_desc": "Outbound connections & data",
      "docs.card_security_title": "Security",
      "docs.card_security_desc": "Hardening & reporting",
      "docs.card_contributing_title": "Contributing",
      "docs.card_contributing_desc": "Licenses & contribution guide",
      "docs.open_btn": "Open document ↗",
      "plans.eyebrow": "Transparent & no surprises",
      "plans.title": "Free on your server and on Android",
      "plans.subtitle":
        "Both the self-hosted Docker edition and the Android app are currently 100% free and ad-free.",
      "plans.p1_title": "Self-Hosted (Web / Docker)",
      "plans.p1_desc":
        "$0 forever · GPL-3.0. Unlimited groups, live polls, standout dishes, public guides, and zero ads.",
      "plans.p1_cta": "Deploy for free →",
      "plans.p2_title": "Android App (Free)",
      "plans.p2_desc":
        "100% offline Local Mode with no API key + native maps + connection to your GastroMap server, with no ads or in-app purchases.",
      "plans.p2_cta": "Download Android ↗",
      "plans.p3_title": "Independent project",
      "plans.p3_desc":
        "No ads or required subscriptions. Check the FAQ or support ongoing development if you find it useful.",
      "plans.p3_cta": "View FAQ →",
      "faq.eyebrow": "FAQ",
      "faq.title": "Quick answers before you start",
      "faq.q1": "Do I need a paid Google Maps API key?",
      "faq.a1":
        "No. The interactive map uses free tiles (OpenStreetMap, Esri Satellite, and key-free Dark mode), merged Photon + Nominatim autocomplete, and free shortlink resolution (maps.app.goo.gl). You can optionally add Google Places API (New) or your own AI key (Gemini, OpenAI, Groq, OpenRouter, or Ollama) on both server and Android Local Mode.",
      "faq.q2": "How do I share a list without friends installing the app?",
      "faq.a2":
        "Generate a direct link to the web viewer (view.html) that opens the list with an interactive map, categories, and tags in any browser (plus an Import in app button), a vertical Story PNG (1080×1920) with optional QR for Instagram/WhatsApp, an editorial PDF, or a .gastromap file.",
      "faq.q3": "Will I lose my places if I switch phones or uninstall in Local Mode?",
      "faq.a3":
        "In Local Mode all your data lives strictly on your phone (no accounts or server). The app reminds you to save a .json backup periodically and lets you export or import it from Import / Export or the Admin panel to move to another phone or your server anytime.",
      "faq.q4": "Why are groups and polls only available on a server?",
      "faq.a4":
        "Local Mode uses no external backend to protect your privacy and work 100% offline. Connecting the Android app to your own GastroMap server unlocks private groups, invites, live polls, and public guides (/guide/…).",
      "faq.q5": "Can I import my saved places from Google Maps?",
      "faq.a5":
        "Yes. On Android you can use the Share button straight from Google Maps to GastroMap. On both app and web you can also import Google Takeout (CSV/GeoJSON), KML, GPX, JSON, or pasted WhatsApp lists with duplicate detection.",
      "faq.q6": "Are there ads or any fees?",
      "faq.a6":
        "Both the web/Docker edition (GPL-3.0 open source) and the Android app are currently 100% free, with no ads, subscriptions, or in-app purchases.",
      "faq.q7": "What does my Docker server need (does it run on Raspberry Pi)?",
      "faq.a7":
        "Official Docker images are multi-architecture (linux/amd64 and linux/arm64), so they run smoothly on VPS, NAS, or Raspberry Pi. Powered by PostgreSQL + PostGIS with zero telemetry, full JSON backups, a 30-day Trash bin, and comfortable performance from ~512 MB RAM.",
      "footer.viewer": "List viewer",
      "footer.demo": "Live demo",
      "footer.docs": "Docs",
      "footer.readme": "README",
      "footer.changelog": "Changelog",
      "footer.privacy": "Privacy",
      "footer.terms": "Terms",
      "footer.donate": "Donate ♥",
      "nav.live_demo": "Live demo",
      "nav.demo_btn": "Live demo ↗",
      "nav.github_short": "GitHub",
      "hero.cta_demo": "Try demo without signing up ↗",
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
        "The web and Docker edition of GastroMap is free open-source software (GPL-3.0) with zero ads or subscriptions. If it helps you save and pick great food spots with friends, you can support us with a donation or via the Android app.",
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
    var ALLOWED_DOC_KINDS = { docs: true, readme: true, changelog: true, sponsors: true };
    var isUnderLandingRoute =
      (window.location.protocol === "http:" || window.location.protocol === "https:") &&
      window.location.pathname.indexOf("/landing") === 0;
    var basePath = isUnderLandingRoute ? "/landing/docs.html" : "docs.html";
    document.querySelectorAll("[data-doc-link]").forEach(function (anchor) {
      var kind = anchor.getAttribute("data-doc-link");
      if (!kind || !Object.prototype.hasOwnProperty.call(ALLOWED_DOC_KINDS, kind)) return;
      var safeKind = encodeURIComponent(kind);
      var safeLang = currentLang === "en" ? "en" : "es";
      anchor.setAttribute("href", basePath + "?tab=" + safeKind + "&lang=" + safeLang);
      anchor.removeAttribute("target");
      anchor.removeAttribute("rel");
    });
  }

  function applyLanguage(lang) {
    currentLang = lang === "en" ? "en" : "es";
    try {
      localStorage.setItem("gastromap_landing_lang", currentLang);
    } catch {
      /* Ignorar si localStorage no está disponible */
    }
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
    /* Inicializar tema, idioma (query ?lang= o localStorage compartido) y listeners */
    var urlLang = new URLSearchParams(window.location.search).get("lang");
    var savedLang = null;
    try {
      savedLang = localStorage.getItem("gastromap_landing_lang");
    } catch {
      savedLang = null;
    }
    if (urlLang === "en" || urlLang === "es") {
      applyLanguage(urlLang);
    } else if (savedLang === "en" || savedLang === "es") {
      applyLanguage(savedLang);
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
        backToTopBtn.hidden = scrollTop < 160;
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

    /* Botón de correo ofuscado (evita exponer la dirección en HTML estático) */
    var managedEmailBtn = document.getElementById("managed-email-btn");
    if (managedEmailBtn) {
      managedEmailBtn.addEventListener("click", function () {
        var user = ["lapubela"].map(function (s) {
          return s.split("").reverse().join("");
        })[0];
        var domain = ["moc", "liamg"].map(function (s) {
          return s.split("").reverse().join("");
        });
        var addr = user + String.fromCharCode(64) + domain[1] + "." + domain[0];
        var subject = encodeURIComponent(
          currentLang === "en"
            ? "GastroMap - Server setup & support"
            : "GastroMap - Instalación y soporte"
        );
        var body = encodeURIComponent(
          currentLang === "en"
            ? "Hi!\n\nI would like help setting up GastroMap on a server:\n- Approximate number of users: \n- Domain / hosting ready (yes/no): \n- Optional AI / backups: \n"
            : "Hola,\n\nMe interesa el servicio de pago para montar GastroMap en un servidor:\n- Número aproximado de usuarios: \n- ¿Tienes ya servidor/dominio? (sí/no): \n- ¿Necesitas IA opcional o copias automáticas?: \n"
        );
        window.location.href = "mail" + "to:" + addr + "?subject=" + subject + "&body=" + body;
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
