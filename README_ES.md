# GastroMap 🍽️

[![Version](https://img.shields.io/badge/version-0.9.10-blue.svg)](https://github.com/alebupal/GastroMap/releases)
[![Docker Hub](https://img.shields.io/docker/pulls/alebupal/gastromap.svg)](https://hub.docker.com/r/alebupal/gastromap/)
[![Google Play](https://img.shields.io/badge/Google%20Play-GastroMap-34A853.svg)](https://play.google.com/store/apps/details?id=com.alebupal.gastromap)
[![Donate PayPal](https://img.shields.io/badge/Donate-PayPal-orange.svg)](https://www.paypal.me/alebupal)
[![License: GPL-3.0-or-later](https://img.shields.io/badge/License-GPL--3.0--or--later-blue.svg)](LICENSE)

Guarda los restaurantes que te recomiendan, compártelos sin obligar a nadie a registrarse y decidid en grupo dónde ir hoy sin perderlos en Google Maps.

### Dos formas de usarlo
- **Para mí (App Android — Modo Local):** personal, 100 % offline, sin cuenta ni servidor. Descarga en **[Google Play](https://play.google.com/store/apps/details?id=com.alebupal.gastromap)**.
- **Para mi grupo (Servidor propio Docker):** tu propia instancia privada. Cada amigo entra desde el navegador (web/PWA) o conectando la app Android en **Modo Servidor**.

### 🌐 Enlaces Oficiales
- **Web oficial y documentación:** https://gastromap.duckdns.org/
- **Demo interactiva en vivo:** https://demo.gastromap.duckdns.org/ *(se reinicia periódicamente)*
  - **Superadmin:** `admin` / `admin`
  - **Usuario normal:** `demo` / `demo`
- **Visor de listas sin servidor:** https://gastromap.duckdns.org/view
- **Documentación:** [Guía completa](DOCUMENTACION.md) · [Self-Hosting](SELF_HOSTING_ES.md) · [Privacidad](PRIVACY_ES.md) · [Seguridad](SECURITY_ES.md) · [Contribuir](CONTRIBUTING_ES.md) · [Cambios](CHANGELOG_ES.md) · [Apoyar](SPONSORS_ES.md)

---

### 📸 Capturas

| Mapa interactivo (claro) | Mapa interactivo (oscuro) |
| :---: | :---: |
| ![GastroMap claro](landing/shot-home.png) | ![GastroMap oscuro](landing/shot-home-dark.png) |
| **Torneo gastronómico** | **Resumen anual (Wrapped)** |
| ![Torneo gastronómico](landing/shot-torneo.png) | ![GastroMap Wrapped](landing/shot-wrapped.png) |

---

## ✨ Qué puedes hacer con GastroMap

- **Guardar en segundos:** comparte un enlace desde Google Maps, Apple Maps o redes sociales, busca locales por nombre con **autocompletado combinado Photon + Nominatim (OSM, sin API de Google)** —rellenando nombre, dirección, coordenadas, enlace de Maps, `#etiquetas` y ocasiones—, pega coordenadas o usa **Apunte rápido («Por completar»)** para anotar una recomendación al vuelo sin ensuciar el mapa.
- **Organizar a tu manera:** filtros por país, ciudad, precio, nota mínima, **comentarios mínimos** (`1+`, `2+`, `4+`, `6+`), planes, `#etiquetas` (las marcadas aparecen primero y con **sinónimos configurables** —ej. `#cookie` ↔ `galleta`—, sugeribles con IA), **sedes múltiples agrupadas**, estado (*Favoritos*, *Quiero ir*, *Ya he ido*, *Por descubrir*), **«Qué pedir» (platos estrella)** —con el listado visible al activar el filtro—, notas privadas y comentarios del grupo.
- **Compartir sin registro:** crea listas temáticas o itinerarios por días, comparte enlaces públicos de solo lectura (`/guide/[slug]`), tarjetas **Story PNG (`1080×1920`)**, **PDF editorial**, calendario **`.ics`**, archivo portable **`.gastromap`** o enlaces sin servidor (`view.html#hash`).
- **Decidir en grupo:** combina **Plan con amigos**, **Para ti (Tus gustos)**, **Al azar** (*Ruleta*, *Torneo 1 vs 1*, *Plan completo*), **Comparador**, **Votaciones en vivo** (servidor) y **Estadísticas / Pasaporte / Wrapped**.
- **Espacios 100 % aislados:** cada usuario tiene su **Mapa Personal** privado y puede crear o unirse a **Grupos de amigos** mediante enlaces de invitación (con caducidad, límite de usos, aprobación opcional y tarjeta Open Graph).
- **Portabilidad y sin encierro:** importa y exporta en **JSON, CSV (Google Takeout), GeoJSON, KML, GPX y PDF**, además de copias completas desde `/admin`.
- **Inteligencia Artificial opcional (BYOK):** desactivada por defecto y compatible con **Google Gemini, Claude, OpenAI, Groq, OpenRouter** (modelos `:free`) y **Ollama**. Incluye:
  - Toggle `✦ IA` en el buscador (con detección de *«cerca de mí»* y barrios/zonas).
  - **`✦ Completar / Auditar con IA`** al crear o editar un sitio: reutiliza tus **etiquetas existentes mediante sinónimos**, separa estrictamente **etiquetas vs. platos destacados** y muestra una **vista previa con checkboxes** (etiquetas a añadir/quitar, platos, ocasiones, precio y nota resumen) antes de guardar.
  - **Búsqueda web opcional al auditar sitios** (desactivada por defecto): elige en Superadmin entre **Gemini nativo** (`google_search` grounding, misma API key, sin Docker extra y compatible con Android Local) o **SearXNG opcional** (`docker compose --profile websearch up -d`, válido para cualquier proveedor) para verificar si un local ha **cerrado permanentemente**, su precio real y su carta, mostrando las **fuentes consultadas**.
  - **Taxonomía IA en dos herramientas separadas:** **`Detectar duplicadas`** (erratas, plurales, tildes) y **`Detectar sinónimos`** (equivalencias semánticas/traducciones), ambas con **checkboxes por etiqueta** para elegir exactamente qué unificar.
  - **Organizar con IA** en listas (2–3 días con notas por comida), **Comparar con IA** (pros/contras, presupuesto y copia para WhatsApp), resumen de opiniones, extracción de listas libres, control de gasto estimado y soporte en Android Modo Local (SQLite nativo).
- **Centro de documentación integrado (8 documentos):** disponible en español e inglés en la landing (`/landing/docs.html`), en la web (`/docs`) y offline dentro de la app Android.
- **App Android completa:** *Modo Local* offline con panel **Administrar** (*Salud de datos*, *Papelera*, *Importar / Restaurar JSON* y pestaña *APIs e IA* con Google Places New BYOK) o conexión directa a tu servidor propio dentro de la app. Incluye compartir desde Google Maps sin pérdidas en arranque en frío, **apertura automática de descargas** (PDF, imágenes, `.ics`), buscador móvil al 100 % con icono de **Acciones rápidas**, menús táctiles ampliados y acceso directo **Añadir sede**.

---

## 🚀 Despliegue Rápido con Docker (Producción)

El `docker-compose.yml` de producción usa la imagen publicada (`alebupal/gastromap:latest`), incluye `healthcheck` en `app` (`/api/health`) y **exige** definir `POSTGRES_PASSWORD` y `SESSION_SECRET`:

```bash
cp .env.example .env
# Genera contraseñas aleatorias en .env:
openssl rand -hex 24   # POSTGRES_PASSWORD
openssl rand -hex 32   # SESSION_SECRET

docker compose up -d
```

- **Registro privado por defecto:** tras crear el primer administrador en `/setup`, el registro queda **solo por invitación**. Si quieres abrirlo (`/register`), actívalo explícitamente en `/admin > Sistema y Auditoría > General y Acceso`.
- **Alerta de seguridad en `/admin`:** avisa si se detectan secretos débiles o placeholders en producción.
- **Desarrollo local:** usa `docker-compose.dev.yml` (arrancado automáticamente por `npm run dev`).
- **Proxies y copias `pg_dump`:** consulta [SELF_HOSTING_ES.md](SELF_HOSTING_ES.md) (ejemplos de Caddy, Traefik y Nginx Proxy Manager).
- **Recuperación CLI de contraseña:**
  ```bash
  docker compose exec app node scripts/reset-admin-password.mjs --password "TuNuevaClaveSegura"
  ```

---

## 📄 Licencias

- **Web / Servidor / Landing (`src/`, `landing/`, `scripts/`, etc.):** `GPL-3.0-or-later` ([LICENSE](LICENSE)).
- **App Android (`android-app/`):** *All rights reserved* ([android-app/LICENSE](android-app/LICENSE)).

Para detalles de colaboración, entorno de desarrollo, `npm run preflight` y compilación de APK/AAB, consulta [CONTRIBUTING_ES.md](CONTRIBUTING_ES.md) y [android-app/README.md](android-app/README.md).
