# GastroMap Guide & Documentation 🍽️

Welcome to the official user, administration, and deployment guide for **GastroMap** (`v0.9.x`)—the platform to save places friends recommend in seconds, share lists without forcing anyone to sign up, and decide as a group where to go.

---

## 📋 Table of Contents
1. [Usage Modes & Key Links](#1-usage-modes--key-links)
2. [Requirements & Docker Deployment](#2-requirements--docker-deployment)
3. [Initial Setup & First Admin](#3-initial-setup--first-admin)
4. [Modules & Features](#4-modules--features)
5. [Quick Note (“To Complete”)](#5-quick-note-to-complete)
6. [Lists, Public Guides & Serverless Viewer](#6-lists-public-guides--serverless-viewer)
7. [Workspaces, Private Groups & Invitations](#7-workspaces-private-groups--invitations)
8. [Interactive Map & Geolocation (PostGIS)](#8-interactive-map--geolocation-postgis)
9. [Import, Export & Administration](#9-import-export--administration)
10. [Internationalization (i18n)](#10-internationalization-i18n)
11. [Security, Privacy & Licensing](#11-security-privacy--licensing)
12. [Android App (Local Mode vs Server Mode)](#12-android-app-local-mode-vs-server-mode)
13. [Versioning & Development](#13-versioning--development)
14. [FAQ](#14-faq)

---

## 1. Usage Modes & Key Links

GastroMap adapts to how you want to use it:

- **For me (Android App — Local Mode):** personal, offline, no account or server required. Your places, lists, notes, and quick notes stay on your phone.
- **For my group (Self-hosted Docker server):** your own private instance. Every friend can join via browser (web/PWA) or by connecting the Android app in **Server Mode**.

### Companion Documentation
- [SELF_HOSTING.md](SELF_HOSTING.md) — Advanced deployment guide, Caddy/Traefik/Nginx Proxy Manager, `pg_dump` backups, and operations.
- [PRIVACY.md](PRIVACY.md) — What data leaves your device or server, when, and how to disable it.
- [SECURITY.md](SECURITY.md) — Security measures, scope, and private vulnerability reporting.
- [CONTRIBUTING.md](CONTRIBUTING.md) — How to contribute and per-folder license table.
- [CHANGELOG.md](CHANGELOG.md) — Full version history and release notes.
- [SPONSORS.md](SPONSORS.md) — Supporters and ways to back the project.

---

## 2. Requirements & Docker Deployment

### Requirements
- A server, mini-PC, NAS, or VPS with **Docker Engine** (24+) and **Docker Compose**.
- **512 MB** minimum free RAM (**1 GB** recommended).
- Port `3000` (or the external port you expose, e.g., `3007:3000`).
- Recommended: HTTPS reverse proxy (**Caddy**, **Traefik**, or **Nginx Proxy Manager**).

### Production (`docker-compose.yml`)
`docker-compose.yml` uses the published image (`alebupal/gastromap:latest`), includes an `app` `healthcheck` (`/api/health`), and **requires** `POSTGRES_PASSWORD` and `SESSION_SECRET` (with no insecure fallback defaults):

1. Copy `.env.example` to `.env` and generate strong secrets:
   ```bash
   cp .env.example .env
   openssl rand -hex 24   # for POSTGRES_PASSWORD
   openssl rand -hex 32   # for SESSION_SECRET
   ```
2. Start the stack:
   ```bash
   docker compose up -d
   ```
3. Open `http://YOUR_SERVER_IP:3007` or your HTTPS domain.

> **Local development:** use `docker-compose.dev.yml` (started automatically by `npm run dev`). For reverse-proxy examples, `pg_dump` backups, and restore steps, see [SELF_HOSTING.md](SELF_HOSTING.md).

> **No server (PaaS):** see [docs/ONE_CLICK_DEPLOY.md](docs/ONE_CLICK_DEPLOY.md) to deploy with PostgreSQL + PostGIS.

---

## 3. Initial Setup & First Admin

On first access to a fresh instance:

1. The app detects there are no users yet and redirects to `/setup`.
2. Create the **Superadmin** account (`@username`, name, email, and password hashed with **Argon2id**).
3. **For security, public registration is disabled by default (*invite-only*).**
   - Invite friends using group invite links (`/groups/join/[token]`) or platform invitations.
   - To enable public signup (`/register`), turn it on explicitly under `/admin > System & Audit > General & Access`.

---

## 4. Modules & Features

### Explorer
- **Universal search & Command Palette (`Ctrl+K` / `⌘+K`):** searches names, cities, addresses, notes, tags, occasions, standout dishes, and comments.
- **Combinable experience filters:**
  - `All`, `Want to go`, `Favorites`, `Visited`, and `Untried` (combinable together).
  - Removable active filter chips (`✕`), **Share view** (URL synced with active filters), and **My filters** (dropdown / mobile bottom-sheet with a **natural-language summary** for each saved filter and automatic **search** when you have 4+).
  - **Closed places toggle:** eye-icon pill next to the counter (`1 closed` / `Hide closed (1)`); when shown, closed spots are always sorted at the bottom.
- **Advanced filters:**
  - Country (`+195`), city, municipality, price ranges (`< €20`, `€20–30`, `€30–40`, `> €40`), minimum rating (`7+`, `8+`, `9+`), **minimum comments** (`1+`, `2+`, `4+`, `6+`), occasions, and `#tags` (selected options float to the top).
  - **Standout dishes (“What to order”):** **With standout dishes** toggle; activating it reveals the dish search box and individual dish pills.
  - **Plan with friends** (11 combinable modes: *Everyone wants to go*, *Favorite of any*, *Highly rated (8+)*, *Tried by some, new to others*, etc.).
  - **For right now** (toggle button for time-of-day filtering; tap again to clear) and **Group gems** (`8+` rated places you haven't visited yet).
  - **Permanently closed places:** hidden by default; toggleable in *Filters*.
- **Sorting:** recent, rating, price, distance, or **For you (Your taste)**, which ranks places matching your favorites and top-rated spots.
- **View modes:** **List**, **Grid** (2 columns on mobile, up to 4 on desktop), **compact** variants, and **Hide map** on desktop.

### Place Cards, Comments & Rich Details
- Category or initials avatar, one-tap copy address, **grouped multi-location branches (`📍 N locations`)** with individual map pins, color-coded price badge, and quick state buttons (`Want to go`, `Visited`, `My rating`).
- **Post-visit nudge:** when marking a place visited without rating it, rate (`1–10`), leave a short note, or dismiss pending prompts.
- **Comments & private note:** tabs (`All`, `Private`, `Community`) always accessible so you can add a comment quickly from any card. Admins can moderate comments (logged in audit).
- **“What to order” (standout dishes):** specific dish recommendations with `👍` upvotes visible on cards, searchable, and filterable.
- **Quick actions:** **Directions** (Google Maps, Apple Maps, Waze, copy coordinates), **Share** (WhatsApp, Instagram, public card `/p/[id]` with Open Graph, and copy details with GastroMap attribution), and grouped `⋮` menu (**Organize**, **Discover**, **Manage**).

### Deciding Where to Go & Group Life
- **Random picker:** three ways to break ties: **Wheel**, **1v1 Tournament**, and **Full plan** (chains 2–3 nearby stops with distances and route).
- **Decision wizard:** step-by-step guided filter (budget, occasion, city, distance, list, or *new to the whole group*).
- **Side-by-side comparator (`⚖️`):** compare up to 3 places, send to WhatsApp, or launch a poll.
- **Live group polls (`🗳️ Vote` — server only):** 2–8 options, single or multiple choice, random tie-breaker, direct link (`/?poll=<id>`), and WhatsApp share.
- **Recent activity (`🔔` — server only):** feed of new places, reviews, and polls across your groups.
- **Stats (`📊 Stats`), Passport & Wrapped:** KPIs, exploration progress, visited countries/cities, friendly group leaderboard, and **Top dishes**.

---

## 5. Quick Note (“To Complete”)

Heard a recommendation while out with friends and don't want to fill in address, map, or categories right now?

- Open **Add → Quick note** to jot it down in 2 seconds (e.g., *“Juni Restaurant, recommended by Martinez”*).
- Quick notes **do not clutter your map, filters, or stats**.
- They live inside the **`To complete (N)`** pill in the explorer (and always accessible from the `⋯` menu).
- From the inbox you can:
  - **Complete place:** opens `/new` with smartly split name and full note; saving removes the quick note automatically.
  - **Search Maps:** jumps straight to a map search to locate the address.
  - **Edit** or **Discard**, with relative date labels (*Today*, *Yesterday*, *N days ago*).
- On **Android**, sharing plain text (without a URL) from WhatsApp or Notes into GastroMap opens directly in *Quick note* mode.

---

## 6. Lists, Public Guides & Serverless Viewer

- **Intuitive list management (`My lists & guides`):**
  - Creating a manual list auto-expands straight into *Add / remove places*.
  - Each collapsed card shows 3 clear actions: **`+ Add places` / `View / edit places ⌄`**, **`Share ▾`** (*Copy link*, *Open guide*, *WhatsApp*, *Story PNG* with 3 themes, and `#hash` link), and **`⋯`** (*Filter on map*, *PDF*, *Calendar `.ics`*, *`.gastromap`*, *Offline*, *Duplicate*, *Rename*, and *Delete*).
- **Itineraries & smart auto-lists:**
  - Reorder stops (`↑`/`↓`), sort **by proximity**, and assign custom day labels and brief notes (**`Route Day X`**).
  - Create **auto-lists** that automatically include future places matching their filter criteria.
- **Public guides (`/guide/[slug]`):** read-only link with route `Polyline`, local trip checklist, *Day-by-day / Full list* switch, **▲ Up** votes, **Save to my GastroMap**, and export to **editorial PDF**, **Story PNG (`1080×1920`)**, **Trip `.ics`**, and **`.gastromap`**.
- **Serverless viewer (`/view`):** open compressed `#hash` links (`view.html#hash`) with no account or backend required, plus direct Android import (`gastromap://import`).
- **Explore lists (`/explore` — optional):** enable under `/admin > System & Audit > General & Access` to browse public lists (*Trending*, *Recent*, *Top voted*).

---

## 7. Workspaces, Private Groups & Invitations

GastroMap keeps data strictly isolated in separate **workspaces**:

- **My Personal Map:** private to you (`group_id = NULL`).
- **Friend Groups:** each group has its own places, members, lists, occasions, and tags.
- **All my places:** combined read-only view with origin badge and workspace filter.
- **Copy or move places across workspaces:** single or bulk from `/admin` and `/group-admin`, with duplicate resolution and *Undo*.
- **Invitations (`/groups/join/[token]`):** configurable expiry (or never-expiring), usage limit (or unlimited), revocation, optional approval, QR code, Open Graph preview (`1200×630`), and tracking of which users (`@username`) redeemed each link. New users can register straight from the group invite link.
- **Roles:**
  - Global: `SUPERADMIN` and `USER`.
  - Per group: `CREATOR`, `GROUP ADMIN`, and `MEMBER`.
- **Group admin panel (`/group-admin`):** unified header sharing the same **user dropdown menu** as Superadmin (avatar, role badge, Explorer/Admin/Docs links, and logout), stats, bulk copy/move, **Data Health** (possible duplicates, same name, and multi-location grouping), **30-day Trash**, members/invites (with QR), **group taxonomy** (search by **name and synonyms**, inline synonym editor, and split AI tools: **`Detect duplicates`** and **`Detect synonyms`**, both with per-tag checkboxes), and settings (export and encrypted per-group Google Places API key).

---

## 8. Interactive Map & Geolocation (PostGIS)

- **PostGIS (`geography(Point, 4326)`):** fast radius and distance spatial queries.
- **Near me & “Drop pin”:** search around your GPS or any manually placed pin (with shortcut *Add place here*).
- **Dynamic clustering, “Search this area”, and layers:** **Streets (OpenStreetMap)**, **Dark** (auto-synced with theme), and **Satellite (Esri)**—no API keys required.
- **Smart link resolution & duplicate guard:** accepts short links (`maps.app.goo.gl`, `g.co/kgs`, `share.google`), Apple Maps links, and coordinates (`lat, lng`). Detects duplicates by link/Place ID, name, or proximity and lets you merge branches as **additional locations**.

---

## 9. Import, Export & Administration

### Supported Formats
- **Export:** **PDF**, **JSON**, **CSV**, **GeoJSON**, **KML**, **GPX**, **Calendar `.ics`**, **Story PNG**, and **`.gastromap`**.
- **Import:** `.json`, `.geojson`, `.kml`, `.gpx`, `.csv` (including **Google Takeout / Google Maps**), and **bulk paste** of up to 20 links or coordinates.

### Superadmin Panel (`/admin`)
Organized into 5 sections: **Overview**, **Groups**, **Users** (platform invites, safe deletion with `@deleted_user`, and *Impersonate*), **Places** (global moderation, Data Health, and paginated Trash), and **System & Audit** (General & Access, Demo, JSON Backups, and Audit Logs).

- **Weak/placeholder secret alert:** if production detects placeholder or weak `SESSION_SECRET`, `POSTGRES_PASSWORD`, or `DATABASE_URL` values, `/admin` shows a critical warning (without exposing values).
- **Optional AI (BYOK):** collapsible **Artificial Intelligence** card in `/admin → System & Audit` below *Settings & Maps*. Supports **Google Gemini, OpenAI, Groq, OpenRouter** (`:free` models), and **Ollama**, with automatic live model loading, connection test, **AES-256-GCM** encrypted keys, and **Usage & estimated cost** panel (real input/output tokens, monthly & all-time totals, reset button).
  - **Search & lists:** inline `✦ AI` search toggle (incl. *“near me”* and district/neighborhood detection), **With AI** quick notes, **Summarize with AI** reviews, **Organize with AI** in lists (2–3 days), **Compare with AI** (pros/cons, budget & WhatsApp copy), and **Extract with AI** freeform import.
  - **AI place audit (`Complete / Audit with AI`):** when clicked inside *Edit Place*, the AI analyzes the name, city, notes, and current values using **all your tag synonyms** (e.g. `cookies` → `galletas`, `cheesecake` → `tartadequeso`) and enforcing a strict rule: **specific menu dishes (`croquetas`, `codillo`, `torrija`, etc.) belong in *Standout dishes*, never in *Tags***. Before saving, it opens an **interactive checkbox preview** to accept or reject each change individually:
    - **Suggested tags to add** (`+tag`) and **current tags suggested to remove** (`-tag`).
    - **Standout dishes** kept separate from tags.
    - **Suggested occasions**, **estimated price range**, and **summary note**.
    - When web search is enabled: **verified location** (`address`, `city`, and `coordinates`, pre-checked only when currently missing), **`Possibly closed`** alert (with short reason and checkbox to set `isClosed`), and clickable **Sources checked**.
  - **Optional web search when auditing places (3 modes in Superadmin):**
    - **Off** (default): AI audits consistency strictly against existing text and taxonomy.
    - **Gemini (native):** uses **`google_search` grounding** with your existing Gemini API key—**no extra Docker container and no extra API key** (runs when clicking *Complete / Audit with AI* and when adding a place if enabled; note Google typically requires a linked billing account for API grounding). Also works in **Android Local Mode** when online.
    - **SearXNG (optional):** free pre-search via an optional **SearXNG** container compatible with **any AI provider** (including **Gemini free tier**, Ollama, Groq, OpenRouter, or OpenAI). Defined in `docker-compose.yml` under `profiles: ["websearch"]` so it is never downloaded unless you opt in: run `docker compose --profile websearch up -d`, select **`SearXNG (optional)`** in *AI Settings*, keep `http://searxng:8080`, and click **`Test`**. On Android Local Mode it only applies if you point to an external URL you host.
    - For security, GastroMap **never** mounts the Docker socket (`/var/run/docker.sock`): the panel toggles usage and checks connectivity, while container lifecycle stays under your control in Docker.
  - **Bulk AI audit & “Incomplete” filter:** in the *Places* table (and *Local Manage* on Android), isolate **Incomplete** spots (missing price `???`, description, or tags) in one click and run **`AI Audit ({n})`** sequentially with checkboxes before saving.
  - **Quick Home button & unified user menu:** both `/admin` and `/group-admin` include a one-tap **`home`** button back to the Explorer and share the mobile slide-up user menu with shortcuts to *Lists*, *Groups*, *Stats*, *Profile*, *Explore*, *Documentation*, and *Clear cache*.
  - **Split AI taxonomy tools (`Tags` tab):**
    - **`Detect duplicates`:** groups typos, singular/plural forms, accents, and spelling variants to merge into a canonical tag.
    - **`Detect synonyms`:** groups semantic equivalents and translations (`cookies` ↔ `galletas`, `cocktail` ↔ `cócteles`) to save them as **synonyms** on the target tag.
    - Both views include **per-tag checkboxes** inside each group so you choose exactly which tags to unify. The **Occasions / Plans** tab no longer displays the duplicate-tags panel.
- **`admin / admin` warning:** alerts you when the default password is still active outside auto-reset demo mode.
- **Docker CLI password recovery:**
  ```bash
  docker compose exec app node scripts/reset-admin-password.mjs --password "YourNewStrongPassword"
  ```
- **Demo environment & auto-reset:** load or clear a complete demo dataset (4 groups, 41 places, 7 public guides in `/explore`, `demo / demo` and `admin / admin`) with optional scheduled reset and PIN/env lock.
- **Update checks:** automatic GitHub Releases check (`/api/version`) with a header badge.

---

## 10. Internationalization (i18n)

- Supported languages: **English (`en`)** and **Spanish (`es`)**.
- Dictionaries in `src/locales/es.json`, `src/locales/en.json`, synced via `src/locales/translations.csv`.
- CLI commands:
  ```bash
  npm run i18n:export   # JSON → translations.csv
  npm run i18n:import   # translations.csv → JSON
  npm run i18n:check    # Verify no missing keys
  ```

---

## 11. Security, Privacy & Licensing

- **Auth & sessions:** **Argon2id** password hashing, `HttpOnly` / `SameSite` / `Secure` cookies (behind HTTPS), and auth rate limiting.
- **Web hardening:** strict security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `CSP`), anti-SSRF link resolution, workspace isolation, and `audit_logs`.
- **Encrypted keys:** optional Google Places and AI provider API keys are encrypted with **AES-256-GCM**.
- **Privacy & outbound connections:** detailed table in [PRIVACY.md](PRIVACY.md).
- **Dual license:** web/server/landing under **GPL-3.0-or-later**; Android app (`android-app/`) **All rights reserved** (see [CONTRIBUTING.md](CONTRIBUTING.md)).

---

## 12. Android App (Local Mode vs Server Mode)

- **Local Mode (offline):** local SQLite storage on your phone (with serialized write queue and 100% offline bundled fonts/icons), with no account or server. Includes **Quick note / To complete**, **multi-location support**, **merged Photon + Nominatim venue search with “Place name” autocomplete**, **Lists**, **Stats by year**, **Manage panel** (with **Data Health**, **Trash**, **Full v3 JSON Import / Restore** —places, dishes, lists, saved filters, quick notes, occasions, and tags with synonyms—, **View / Edit** button in *Places*, and **`APIs & AI`** tab to store your AI key, **audit web search selector** —**Gemini native** works directly from your phone when online; **SearXNG** only via an external URL— and/or **Google Places API (New)** key with monthly limit, cache savings, and cost tracker in native SQLite), short Maps link resolution, direct `.gastromap` file opening, and viewer import (`gastromap://import`).
- **Server Mode:** connect to your Docker instance from the avatar menu (or `/login`) for private groups, polls, activity feed, and public guides, loaded directly inside the app without opening Chrome.
- **Touch menus & modals:** on mobile, every context menu and modal opens as a bottom-sheet with background scroll locking and smooth drag-to-close from the top handle bar.
- **External links in browser:** external `http://`/`https://` links (GitHub, official site, PayPal, Google Play, WhatsApp, Instagram) open in Chrome / your default browser instead of inside the `WebView`.
- **Offline docs:** readable inside the app with no connection.

---

## 13. Versioning & Development

A single source of truth keeps every version synchronized (`package.json` + `scripts/bump-version.mjs`):

```bash
npm run bump -- 0.8.8    # Syncs package.json, android-app/, READMEs, and landing (incl. subpages)
npm run version:check    # Checks all versions match
npm run preflight        # version:check + i18n:check + security:check + tsc (web & Android) + eslint + tests
npm run security:check   # Static security scan
npm test                 # Automated test suite
```

---

## 14. FAQ

### Is registration open by default after Docker setup?
No. Since `v0.8.6`, registration is **invite-only by default**. You can enable public signup explicitly in `/admin > System & Audit > General & Access`.

### Can I use GastroMap without hosting a server?
Yes. On Android, use **Local Mode** completely offline without an account.

### What is the difference between `docker-compose.yml` and `docker-compose.dev.yml`?
`docker-compose.yml` is for **production** (published image, required secrets, and `app` healthcheck). `docker-compose.dev.yml` is for **local development**.

### How should I back up production data?
Use `/admin` JSON backup/restore alongside scheduled `pg_dump` backups as described in [SELF_HOSTING.md](SELF_HOSTING.md).

### Where do I report bugs or security vulnerabilities?
- Bugs & feature requests: [GitHub Issues](https://github.com/alebupal/GastroMap/issues).
- Security vulnerabilities: see [SECURITY.md](SECURITY.md).
