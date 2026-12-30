# GastroMap 🍽️

[Versión en Español](README_ES.md)

[![Version](https://img.shields.io/badge/version-0.9.10-blue.svg)](https://github.com/alebupal/GastroMap/releases)
[![Docker Hub](https://img.shields.io/docker/pulls/alebupal/gastromap.svg)](https://hub.docker.com/r/alebupal/gastromap/)
[![Google Play](https://img.shields.io/badge/Google%20Play-GastroMap-34A853.svg)](https://play.google.com/store/apps/details?id=com.alebupal.gastromap)
[![Donate PayPal](https://img.shields.io/badge/Donate-PayPal-orange.svg)](https://www.paypal.me/alebupal)
[![License: GPL-3.0-or-later](https://img.shields.io/badge/License-GPL--3.0--or--later-blue.svg)](LICENSE)

Save the restaurants friends recommend, share lists without forcing anyone to sign up, and decide as a group where to go today—without losing them inside Google Maps.

### Two ways to use it
- **For me (Android App — Local Mode):** personal, 100% offline, no account or server required. Get it on **[Google Play](https://play.google.com/store/apps/details?id=com.alebupal.gastromap)**.
- **For my group (Self-hosted Docker server):** your own private instance. Every friend joins via browser (web/PWA) or by connecting the Android app in **Server Mode**.

### 🌐 Official Links
- **Official Website & Docs:** https://gastromap.duckdns.org/
- **Live Interactive Demo:** https://demo.gastromap.duckdns.org/ *(auto-resets periodically)*
  - **Superadmin:** `admin` / `admin`
  - **Standard user:** `demo` / `demo`
- **Serverless List Viewer:** https://gastromap.duckdns.org/view
- **Documentation:** [Full Guide](DOCUMENTATION.md) · [Self-Hosting](SELF_HOSTING.md) · [Privacy](PRIVACY.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Sponsors](SPONSORS.md)

---

### 📸 Screenshots

| Interactive map (light) | Interactive map (dark) |
| :---: | :---: |
| ![GastroMap light](landing/shot-home.png) | ![GastroMap dark](landing/shot-home-dark.png) |
| **Food tournament** | **Yearly summary (Wrapped)** |
| ![Food tournament](landing/shot-torneo.png) | ![GastroMap Wrapped](landing/shot-wrapped.png) |

---

## ✨ What You Can Do with GastroMap

- **Save in seconds:** share a link from Google Maps, Apple Maps, or social media, search venues by name with **merged Photon + Nominatim autocomplete (OSM, no Google API)** —filling name, address, coordinates, Maps link, `#tags`, and occasions—, paste coordinates, or use **Quick note (“To complete”)** to jot down a recommendation on the fly without cluttering your map.
- **Organize your way:** filter by country, city, price, minimum rating, **minimum comments** (`1+`, `2+`, `4+`, `6+`), occasions, `#tags` (selected items float to the top and support **custom synonyms** —e.g. `#cookie` ↔ `biscuit`—, with optional AI suggestions), **grouped multi-location branches**, status (*Favorites*, *Want to go*, *Visited*, *Untried*), **“What to order” (standout dishes)** —dish list revealed when the toggle is enabled—, private notes, and group comments.
- **Share without signup:** build themed lists or day-by-day itineraries, share read-only public links (`/guide/[slug]`), **Story PNG cards (`1080×1920`)**, **editorial PDFs**, **`.ics` calendars**, portable **`.gastromap`** files, or serverless links (`view.html#hash`).
- **Decide as a group:** combine **Plan with friends**, **For you (Your taste)**, **Random picker** (*Wheel*, *1v1 Tournament*, *Full plan*), **Comparator**, **Live polls** (server), and **Stats / Passport / Wrapped**.
- **100% isolated workspaces:** every user gets a private **Personal Map** and can create or join **Friend Groups** via invite links (expiry, usage cap, optional approval, and Open Graph previews).
- **Portability & zero lock-in:** import and export **JSON, CSV (Google Takeout), GeoJSON, KML, GPX, and PDF**, plus full JSON backups in `/admin`.
- **Optional AI (BYOK):** disabled by default and compatible with **Google Gemini, Claude, OpenAI, Groq, OpenRouter** (`:free` models), and **Ollama**. Includes:
  - Inline `✦ AI` search toggle (with *“near me”* and district/neighborhood detection).
  - **`✦ Complete / Audit with AI`** when creating or editing a place: reuses your **existing tags via synonyms**, enforces strict **tag vs. standout dish** separation, and opens an **interactive checkbox preview** (tags to add/remove, dishes, occasions, price range, and summary note) before saving.
  - **Optional web search when auditing places** (off by default): choose in Superadmin between **Gemini native** (`google_search` grounding, same API key, no extra Docker, works in Android Local too) or **optional SearXNG** (`docker compose --profile websearch up -d`, works with any provider) to check for **permanent closures**, real pricing, and menu details, displaying clickable **sources checked**.
  - **Split AI taxonomy tools:** **`Detect duplicates`** (typos, plurals, accents) and **`Detect synonyms`** (semantic equivalents/translations), both with **per-tag checkboxes** so you choose exactly which tags to unify.
  - **Organize with AI** in lists (2–3 days with meal tips), **Compare with AI** (pros/cons, budget estimate & WhatsApp copy), review summaries, freeform list extraction, estimated cost tracking, and full Android Local Mode support (native SQLite).
- **Built-in Documentation Center (8 docs):** available in English and Spanish on the landing (`/landing/docs.html`), web app (`/docs`), and offline inside the Android app.
- **Full Android app:** offline *Local Mode* with **Manage** panel (*Data Health*, *Trash*, *Import / Restore JSON*, and *APIs & AI* with optional Google Places New BYOK) or connected to your self-hosted server right inside the app. Includes reliable Share-from-Maps on cold start, **auto-open downloads** (PDF, images, `.ics`), 100%-width mobile search with integrated **Quick actions**, larger touch menus, and an **Add branch** shortcut.

---

## 🚀 Quick Deployment with Docker (Production)

The production `docker-compose.yml` uses the published image (`alebupal/gastromap:latest`), includes an `app` `healthcheck` (`/api/health`), and **requires** `POSTGRES_PASSWORD` and `SESSION_SECRET`:

```bash
cp .env.example .env
# Generate random secrets for .env:
openssl rand -hex 24   # POSTGRES_PASSWORD
openssl rand -hex 32   # SESSION_SECRET

docker compose up -d
```

- **Invite-only by default:** after creating the first admin on `/setup`, signup stays **invite-only**. To enable open registration (`/register`), turn it on explicitly under `/admin > System & Audit > General & Access`.
- **`/admin` security alert:** warns if weak or placeholder secrets are detected in production.
- **Local development:** use `docker-compose.dev.yml` (started automatically by `npm run dev`).
- **Reverse proxies & `pg_dump` backups:** see [SELF_HOSTING.md](SELF_HOSTING.md) (Caddy, Traefik, and Nginx Proxy Manager examples).
- **Docker CLI password recovery:**
  ```bash
  docker compose exec app node scripts/reset-admin-password.mjs --password "YourNewStrongPassword"
  ```

---

## 📄 Licenses

- **Web / Server / Landing (`src/`, `landing/`, `scripts/`, etc.):** `GPL-3.0-or-later` ([LICENSE](LICENSE)).
- **Android App (`android-app/`):** *All rights reserved* ([android-app/LICENSE](android-app/LICENSE)).

For contribution guidelines, dev setup, `npm run preflight`, and APK/AAB builds, see [CONTRIBUTING.md](CONTRIBUTING.md) and [android-app/README.md](android-app/README.md).
