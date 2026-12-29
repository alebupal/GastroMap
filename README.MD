# GastroMap 🍽️

[Versión en Español](README_ES.MD)

[![Version](https://img.shields.io/badge/version-0.8.6-blue.svg)](https://github.com/alebupal/GastroMap/releases)
[![Docker Hub](https://img.shields.io/docker/pulls/alebupal/gastromap.svg)](https://hub.docker.com/r/alebupal/gastromap/)
[![Donate PayPal](https://img.shields.io/badge/Donate-PayPal-orange.svg)](https://www.paypal.me/alebupal)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)

**GastroMap** is a private, self-hosted web application to save, organize, discover, and decide where to eat, have tapas, or grab drinks with friends, partner, or family.

Built with a **mobile-first** approach and installable as a **PWA**, it lets you add places in seconds (even by sharing directly from Google Maps, Instagram, or TikTok) and solves the everyday question of *“Where should we go today?”* with guided distance, occasion, and budget filters, or by rolling a dice.

### 🌐 Project Website & Live Demo

* **Official Website (Landing & Docs):** https://gastromap.duckdns.org/
* **Live Interactive Demo:** https://demo.gastromap.duckdns.org/ *(periodically auto-resets back to the full showcase dataset)*
* **Demo login accounts:**
  * **Superadmin:** username `admin` · password `admin` *(full access to `/admin`, user management, Data Health, and demo auto-reset)*
  * **Standard user:** username `demo` · password `demo` *(explore groups & Personal Map, vote in live polls, trip itineraries, and multi-branch spots)*

---

### 📸 Screenshots

| Interactive map (light) | Interactive map (dark) |
| :---: | :---: |
| ![GastroMap light](landing/shot-home.png) | ![GastroMap dark](landing/shot-home-dark.png) |
| **Food tournament** | **Yearly summary (Wrapped)** |
| ![Food tournament](landing/shot-torneo.png) | ![GastroMap Wrapped](landing/shot-wrapped.png) |

---

## ✨ Key Features

* **➕ Ultra-Fast Place Ingestion:**
  * Compatible with the **Web Share Target API**: Share a link directly from Google Maps or social networks and open the place card instantly on your phone.
  * Top banner showing the destination space (*«Adding to…»*), automatic cross-space detection to **import basic venue details**, **preventive duplicate blocking and smart brand/name or proximity matching across primary and extra branches** (offering to **add as an extra address** right from live suggestions or on submit, or save separately), automatic URL resolution for Google Maps (`maps.app.goo.gl`, `google.com/maps`, `share.google`), **Apple Maps**, and **raw coordinates** (`lat, lon`) with mobile fallback, plus a **Search on Google** shortcut on every card.
  * Optional **Google Places API (New)** enrichment with **per-group encrypted API keys**, configurable monthly quotas (`900/mo` global, `50/mo` per group), 30-day shared cache, and free OpenStreetMap + Open Graph fallback.
  * Fast classification across 8 default plans (*Breakfast / Brunch, Tapas / Drinks, Lunch / Dinner, Casual / Quick, Coffee / Dessert, Cocktails / Drinks, Date / Special, Groups / Celebration*) customizable with emojis or **Material Symbols** icons, plus price range (`€` to `€€€€` or `???` so unknown places aren't left out).

* **🔍 Main Explorer & Universal Search (Stitch UI/UX Design):**
  * **Unified search bar, Quick Guide (`?`) & Command Palette (`Ctrl+K` / `⌘+K`)**: Rounded search input with keyboard-driven `⌘K` quick launcher, **`?` «How it works»** visual guide and contextual tooltips on key features, plus inline quick action pills (`🎯 Assistant`, `🎲 Random`, `📦 Import`, `📍 Near me`, and `➕ Add place`).
  * **Segmented experience filters (Row 1) & Shareable Views**: Personal status tabs (`All`, `⭐ Favorites`, `🕒 Want to go`, `✅ Visited`, `✨ To discover`), live URL query param sync with a **«Share view»** button, active filter chip (`✕`), and `💾 Save` button.
  * **Two-tier segmentation (Row 2) & Dining with friends**: Searchable dropdowns for countries (+195) and cities (accent-insensitive search), explicit price range chips (`< 20 €`, `20-30 €`, `30-40 €`, `> 40 €`), quick **minimum rating filter** (`★ 7+`, `★ 8+`, `★ 9+`), **«Dining with friends»** filter (including places *«New for the whole group»*), **list / guide filter** both in the filter bar and the *Decision Assistant*, featured tags with animated `+ Filters` panel, and actionable empty state with removable active-filter chips.
  * **Stitch-styled place cards, Multi-Branch Venues & «✨ For you» sorting**: Category-themed avatar, **grouped branches** in a single card with expandable address list (`📍 N branches`), branch selector inside *Directions*, and branch management in *Edit*, **clickable occasions, `#tags`, and city** for instant filtering, address with pin and **one-tap copy**, **color-scaled price badge** (`< 20 €` to `> 40 €`), state-coded left border (**Visited**, **Pending**, **Closed**, **To discover**), **walking & driving ETAs (`🚶 / 🚗`)** next to distances, **«⚠️ Perm. closed»** status, group social pulse (`🕒`, `✅`, `★`) and group average rating visible in dense modes as well, **«✨ For you» sorting**, **public card links (`/p/[id]`)** without exposing private data, separate *Directions*, *Share*, and sectioned `⋮` menus, plus synchronized card ↔ map hover.
  * **Modern Pagination, Combinable View Modes (`List` / `Grid` + `Compact`), Wide Catalog & Skeletons**: Combinable view controls inside a desktop sticky bar and mobile panel featuring an **exploration progress micro-bar**, true **2-column mobile grid** and up to **4 columns** on desktop with **Hide map**, page-size selector starting at **5 items per page**, accessible **saved filters** on mobile, saved local preferences across explorer and admin views, live map count, smooth *skeleton* loading transitions, and default **«Scroll list»** mode on mobile.

* **🗺️ Interactive Leaflet Map:**
  * Zero-cost OpenStreetMap and Esri Satellite tiles (no API keys or quotas), **automatic Dark map layer** synced with the app's light/dark theme, **hover name tooltips** on map pins, layer switcher, **«🔍 Search this area»**, **«🎯 Pin point»** radius search without GPS, color legend, and **fullscreen** mode.
  * Dynamic marker clustering and color-coded status badges.

* **🌍 Independent Spaces, Friend Groups, Personal Map & Guides:**
  * Self-hosted on your own infrastructure (Docker), with **open public registration** (`/register`) or **invite-only mode** configurable in `/admin > System & Audit`.
  * **100% Isolated Multi-Space Architecture**: Every user gets **🏠 My Personal Map** (strictly private) and can create (empty, with 8 default plans, or cloning taxonomy from another group) or join unlimited **🍻 Friend Groups** via magic links (`/groups/join/[token]`) with optional admin approval. Each group operates like its own independent app with its own places, plans, tags, lists, **per-group admin panel (`/group-admin`)** with **ownership transfer & safe group leave**, author reassignment and **`👻 @usuario_eliminado` ghost account**, bulk copy/move across spaces with duplicate detection and **Undo**, **30-day Trash**, and a **Data health** tab—plus a combined **🌍 All my places** view and searchable header switcher.
  * **Shareable Lists, Public Exploration (`/explore`), Trip Itineraries & Auto-Updating Smart Lists**: Curate themed collections (trips, tapas routes, special dinners) by **bulk-adding all results from any active filter («To list»), duplicating existing lists, filtering the explorer map by any list (with route polyline), exporting direct PDFs or full multi-day trip `.ics` calendars, auto-sorting stops by proximity (`Sort by proximity`), opening full or per-day Google Maps routes straight from *My lists*, assigning trip days (`Day 1`, `Day 2`…) and stop notes, or enabling ⚡ auto-updating rule-based lists**, and toggle a **read-only public link** (`/guide/[slug]`) with an interactive map, route polyline, **local trip checklist**, **day-by-day itinerary view**, **▲ Up** votes, and PDF/trip `.ics` exports without sign-up. When enabled by an administrator in `/admin > System & Audit`, users can browse shared guides in **`/explore`** sorted by **🔥 Trending**, **🕒 Recent**, or **🏆 Top voted** across **Today / Week / Month / Year / All time**, give **▲ Up** votes, and **import any full list or individual venue** straight into their group or Personal Map.
  * **Live Group Polls (`🗳️`), Calendar (`.ics`) & Activity Feed (`🔔`)**: Launch «Where are we going today?» polls inside your shared groups (with cross-space deep links and quick WhatsApp sharing), export **`.ics` events for Apple/Google Calendar** from cards, polls, or *🎲 Random Pick* (featuring **1v1 Bracket** and **Full Evening Chained Plan** modes), discover nearby spots around any venue (**Find nearby places**) with walking/driving **ETA estimates**, open destinations in **Waze**, and follow group activity from the header.
  * Private personal notes and collaborative comments on each place, moderated by place authors and group administrators.

* **📊 Personal Statistics, Passport, Annual «Wrapped» & Scalable 5-Section Admin Panel (`/admin`):**
  * Personal stats dashboard (`📊 Stats`) with **space filtering**, **exploration progress** (*To discover* / `% visited`), collapsible **My groups** breakdown, **Passport & Group Leaderboard** tab (conquered countries/cities and friendly group awards), plus an interactive annual **«Wrapped»** summary focused on places tried, favorites saved, catalog contributions, and reviews.
  * **Scalable 5-Section Superadmin Panel (`/admin`)** with Stitch sidebar navigation: **Overview** (KPIs + Top groups), **Groups** (paginated directory linking to `/group-admin`), **Users** (*«Groups & roles»* modal, permissions legend, safe user deletion with reassignment, and platform invites), **Places** (global moderation, bulk copy/move, **Data health** with multi-venue branch grouping/merging plus persistent **Dismiss / Restore**, and **Trash**), and **System & Audit** (API quotas, full JSON backups, **multi-group demo seeder + PIN/`.env`-locked auto-resetting demo**, and audit log).

* **⚖️ Comparator, WhatsApp Share, Saved Filters & Import / Export:**
  * Side-by-side place comparator (`⚖️`) for up to 3 establishments with 1-tap **Send to WhatsApp**, plain-text copy, and **Create poll** actions.
  * Saved filter presets (`💾`) with persistent label, multi-criteria sorting, centered quick actions, and live searchable taxonomies with progressive «Show more» loading.
  * Export in **native PDF (printable A4), JSON, CSV, GeoJSON, KML, and GPX**; import from **JSON, GeoJSON, Google Takeout (Spanish/English CSV & GeoJSON), KML, GPX, CSV, and bulk-pasted Google Maps / `share.google` / Apple Maps / raw coordinates** with automatic deduplication, preview, and downloadable sample templates.
  * Bulk place backup downloads directly from the admin management table.

* **🌐 Multi-language System (i18n):**
  * Full support for multiple languages (Spanish 🇪🇸 / English 🇬🇧) powered by JSON dictionaries and CSV sync architecture.
  * Custom scalable language dropdown (with built-in search for 6+ languages) across header, profile, and admin panels, plus CLI sync scripts (`npm run i18n:export`, `npm run i18n:import`, `npm run i18n:check`).

* **📱 Mobile Experience (PWA), Full Offline Cache & Dark/Light Mode:**
  * High-end visual redesign featuring **Plus Jakarta Sans** typography, segmented dual theme switcher, mobile status bar color automatically synced with light/dark mode, PWA status strip, and place cards with culinary initials avatars.
  * Native-feeling Stitch mobile UI featuring a pill search bar with `List / Map` toggle, horizontal quick chips, an overlapping **Bottom Sheet** below the map («Featured Places»), **bottom-sheet modals with native swipe-to-close gesture**, scroll-preserving mobile menu, iOS input auto-zoom prevention, and a fixed **bottom navigation bar** (`Explore`, `Add`, `Stats`, `Menu`).
  * Quick action buttons (`🎯 Assistant`, `🎲 Random`, `📦 Import / Export`, `📍 Near me`) 100% justified in an adaptive grid to maximize full screen width.
  * Discreet floating «Back to Top» button positioned cleanly above the mobile bottom bar with glassmorphism styling that tracks both window and inner list scrolling.
  * Optimized for mobile and desktop with local data caching for fast offline browsing.
  * Interactive Light and Dark Mode switcher (☀️ / 🌙) persisted in `localStorage` without FOUC (flash of unstyled content), keeping the mobile browser status bar matched to the active theme.

* **🛡️ Security, Auditing & Backups:**
  * In-memory rate limiting with per-bucket expiration and entry cap, plus strict space permission checks and input range/length validation across all actions.
  * Strict security headers (CSP, X-Frame-Options, automatic HSTS in production over HTTPS) and anti-XSS sanitization in Leaflet popups and markers.
  * One-click full JSON database backup and restore (25 MB cap) from the admin dashboard (preserving the active admin session) with audit trail.
  * Multi-architecture Docker images (`linux/amd64` and `linux/arm64`) published on every release.

* **📚 In-App Documentation (`/docs`) & Public Landing Page (`/landing`):**
  * Official documentation and changelog viewer directly within the app, served straight from the local files packaged in the instance in Spanish 🇪🇸 / English 🇬🇧.
  * **Static Landing Page at `/landing`**: Responsive showcase page with an interactive mini-explorer, Docker Compose deployment guide, and its own standalone documentation viewer (`/landing/docs.html`) for Docs, README, and Changelog.
  * **Automatic update alerts**: Checks GitHub Releases in the background and displays an interactive header pill whenever a newer version is published, plus a manual check button in `/admin > Settings`.

* **📱 Dual Android App (Offline Local Mode & Self-Hosted Server):**
  * Available on **[Google Play](https://play.google.com/store/apps/details?id=com.alebupal.gastromap)** with a clear first-launch picker (**Local Mode** vs **Connect to my server**) and quick mode switching from the user menu or `/login` (inside the Android app only).
  * **100% offline Local Mode**: Full Personal Map on your device (interactive map, filters, standout dishes, sample lists, roulette, remembered password-free local profile, and a lightweight **Admin** panel for venues, category/tag merging, and backups saved to `Downloads/GastroMap/`) with no account or server required.
  * **Connect to your server**: Switch anytime to your self-hosted instance (automatically verified via `/api/health`) for groups, live polls/voting, and public guides (ads are automatically hidden).

* **🔗 Serverless List Sharing (`view.html`, Story PNG & `.gastromap`):**
  * **Static web viewer (`https://gastromap.duckdns.org/view`)**: Open shared lists with an interactive map (no connecting route lines), **categories, and `#tags`** in any browser via compressed `#hash` links or external JSON (`?src=`), plus direct app import (`gastromap://import`).
  * **Story PNG (`1080×1920`) & Editorial PDF**: Generate vertical cards ready for Instagram Stories / WhatsApp (3 themes + optional QR) or redesigned ES/EN editorial PDF catalogs.
  * **`.gastromap` file**: Export and import complete lists in a portable standard format from My Lists and public guides.

* **🛠️ Admin Dashboard & Database Integrity:**
  * Complete user management: create users directly, edit profile fields (name, @username, email, role, status), perform instant password resets, and use **«Log in as user»** (with a persistent top alert banner and one-click return to admin).
  * Advanced invitation registry: list all issued tokens with real-time status (Active 🟢, Used ✓, Expired ⏳), copy links on demand, and revoke invitations before their expiration date.
  * Paginated global places table with **automatic potential-duplicate detection and one-click merge inside *Data health***, bulk deletion, and an administrative **Audit Log** tracking critical actions.
  * Strict taxonomy management: dedicated Categories and Tags sections, bulk delete, and «🧹 Delete empty» with pre-confirmation modals.
  * Cascade deletion integrity: removing a place or user atomically purges all comments, notes, visits, and relational dependencies without leaving orphaned records.

---

## 🚀 Quick Deployment with Docker Compose

The easiest way to run GastroMap is using Docker Compose:

```yaml
services:
  db:
    image: postgis/postgis:16-3.4-alpine
    container_name: gastromap_db
    restart: unless-stopped
    environment:
      POSTGRES_DB: gastromap
      POSTGRES_USER: gastromap
      POSTGRES_PASSWORD: your_secure_password_here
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
      DATABASE_URL: postgres://gastromap:your_secure_password_here@db:5432/gastromap
      SESSION_SECRET: change_this_secret_to_a_long_random_string
      PORT: 3000
    depends_on:
      db:
        condition: service_healthy

volumes:
  pgdata:
```

Start the stack with:
```bash
docker compose up -d
```

### 🌐 Custom Domains & Docker Admin Password Recovery
- **Split Landing & App domains (optional)**: Set `NEXT_PUBLIC_LANDING_URL=https://gastromap.duckdns.org`, `NEXT_PUBLIC_APP_URL=https://demo.gastromap.duckdns.org`, and `SERVER_ACTION_ALLOWED_ORIGINS` to serve the showcase landing (`landing/`) at the root domain and the web app (`/login`) cleanly behind a reverse proxy.
- **Reset Superadmin password from Docker CLI**: If you ever lose admin access, reset any superadmin password and invalidate active sessions straight from the container:
  ```bash
  docker compose exec app node scripts/reset-admin-password.mjs --list
  docker compose exec app node scripts/reset-admin-password.mjs --password "YourNewSecurePassword"
  docker compose exec app node scripts/reset-admin-password.mjs --unlock-demo
  ```
- **Tamper-proof Public Demo in Docker**: To prevent visitors logged in as `admin / admin` from turning off demo auto-reset or wiping/overwriting settings, set `DEMO_AUTO_RESET_ENABLED=true`, `DEMO_AUTO_RESET_LOCKED=true`, `DEMO_AUTO_RESET_INTERVAL_MINUTES=60`, and `DEMO_AUTO_RESET_SCOPE=full_instance` (or configure a Master lock PIN inside `/admin > Demo Data`).

---

## 🛠️ Tech Stack

* **Frontend & Backend:** [Next.js 16](https://nextjs.org/) (App Router, Server Actions, TypeScript)
* **Database:** [PostgreSQL 16](https://www.postgresql.org/) with [PostGIS 3.4](https://postgis.net/) extension
* **ORM:** [Drizzle ORM](https://orm.drizzle.team/) + Drizzle Kit
* **UI & Styling:** [Tailwind CSS](https://tailwindcss.com/)
* **Maps:** [Leaflet](https://leafletjs.com/) + OpenStreetMap
* **CI/CD:** GitHub Actions with multi-arch building (`linux/amd64`, `linux/arm64`) for Docker Hub

---

## 🤝 How to Contribute (Step-by-Step Guide for Humans & AI Assistants)

Contributions are welcome! This guide is written with clear technical instructions so that **anyone can pass it directly to an AI coding assistant (Cursor, Claude Code, Copilot, ChatGPT, etc.) to perform the contribution end-to-end**.

### 🤖 AI Agent Quick Context
* **Architecture:** Full-stack monolith using Next.js 16 (App Router, strict TypeScript, Server Actions, and Server Components).
* **Database:** PostgreSQL 16 with PostGIS managed via Drizzle ORM (`src/db/schema.ts`).
* **UI:** Tailwind CSS with a mobile-first, touch-friendly design.
* **Auth & Security:** Native PostgreSQL sessions (`sessions`) with `HttpOnly` cookies (auto-`Secure` behind HTTPS), Argon2id password hashing, anti-SSRF Maps URL validation, and AES-256-GCM API key encryption.

---

### 📋 Contribution Workflow

#### 1. Fork & Branch
Fork the repository on GitHub, clone it locally, and create a descriptive branch:
```bash
git clone https://github.com/YOUR_USERNAME/GastroMap.git
cd GastroMap

# For a new feature:
git checkout -b feature/short-description

# For a bugfix:
git checkout -b fix/short-description
```

#### 2. Start the Local Environment (1-Command Setup)
Install dependencies and launch the dev server:
```bash
npm install
npm run dev
```
*(This automatically boots the PostgreSQL/PostGIS container in Docker and starts Next.js on `http://localhost:3000`)*.

#### 3. Coding, Parity & Commit Guidelines
* **Strict Types:** All new code must be fully typed in TypeScript without unjustified `any`.
* **Translations (i18n):** Every new visible string must be added to both `src/locales/es.json` and `src/locales/en.json`, then synced via `node scripts/i18n-csv.mjs export`.
* **Dual Parity (Web ↔ Android):** If you change a Server Action contract, validation, or shared modal, update its counterpart inside `android-app/` (`src/shims/actions/*` and `src/local/*`) and verify `cd android-app && npm run build`.
* **Database Changes:** If you modify `src/db/schema.ts`, generate and apply migrations:
  ```bash
  npm run db:generate
  npm run db:migrate
  ```
* **Keep Docs Updated:** For feature changes, update `CHANGELOG_ES.MD` / `CHANGELOG.MD` (split into **Web / Server (Docker)** and **Android App**), `README_ES.MD` / `README.MD`, and `DOCUMENTACION.MD` / `DOCUMENTATION.MD`.
* **Security & Secrets:** Never commit `.env`, `.env.android`, keystores (`*.jks`, `*.keystore`), binaries (`*.apk`, `*.aab`), or private files. Avoid `Math.random()`, `eval()`, `sql.raw()`, or unsanitized HTML.
* **Conventional Commits:**
  * `feat: ...` for new capabilities.
  * `fix: ...` for bug fixes.
  * `docs: ...` for documentation updates.
  * `refactor: ...` for code refactoring without behavior changes.
  * `style: ...` for UI/Tailwind polish.

#### 4. Mandatory Pre-Flight Verification
Before committing and pushing, run the full verification suite (i18n, static security, TypeScript, ESLint, and tests):
```bash
npm run preflight
npm run build
```
*(If you touched shared UI or Android logic, also verify `cd android-app && npm run build`)*.

---

### 📱 Building the Android APK / AAB

To build your own GastroMap APK from `android-app/`:

```bash
# 1. Install dependencies in root and android-app/
npm ci
cd android-app
npm ci

# 2. Build the web/mobile bundle (outputs to www/)
npm run build

# 3. Generate and sync the native Capacitor project
npx cap add android
npx cap sync android

# 4. Apply icons, MainActivity, deep links, SDK 36, and version (version.json)
node scripts/patch-android.mjs

# 5. Build an installable debug APK (no keystore required)
cd android
./gradlew assembleDebug --no-daemon
# Output: android/app/build/outputs/apk/debug/app-debug.apk
```

* **Signed AAB for Google Play:** from `android-app/`, run `bash scripts/build-aab.sh` (requires your local `.env.android` and keystore).
* **Automated GitHub Actions build:** `.github/workflows/android-apk.yml` builds the APK on each release tag (signed when `ANDROID_KEYSTORE_*` secrets are configured, or `debug` otherwise).

---

### 🚀 Pull Request Template

1. Push your branch to GitHub:
   ```bash
   git push -u origin feature/short-description
   ```
2. Navigate to your fork on GitHub and click **Compare & pull request**.
3. Fill in the PR description using this template:

```markdown
### 📝 Description of Changes
A concise summary of what this PR introduces or fixes.

### 🎯 Motivation & Context
Why is this change needed? What user scenario or issue does it address?

### 🧪 How Was This Tested?
- [ ] `npm run preflight` passes cleanly (i18n, security, tsc, eslint, and tests).
- [ ] Production build verified via `npm run build` (and `cd android-app && npm run build` if applicable).
- [ ] Tested locally on `http://localhost:3000` and mobile/responsive viewport.
- [ ] Strings added to `es.json` + `en.json` and synced in `translations.csv`.
- [ ] Drizzle migrations generated and applied (if DB changed).
- [ ] Docs and `CHANGELOG*.MD` updated (splitting Web/Server and Android App).

### 📸 Screenshots or Logs (optional)
*(Add if there are UI or visual updates)*
```

---

## ☕ Support the Project

If GastroMap helps you organize and discover delicious places, consider supporting its maintenance:

- ☕ **Donate with PayPal**: [paypal.me/alebupal](https://www.paypal.me/alebupal)
- ⭐ **Star the repository** on GitHub.
- 🐳 **Rate the image** on Docker Hub: [alebupal/gastromap](https://hub.docker.com/r/alebupal/gastromap/)

### ❤️ Sponsors & Supporters

Thanks to everyone helping keep GastroMap growing:

- **manueltomu** *(First sponsor)* ❤️

See the full list and how to be featured in [SPONSORS.MD](SPONSORS.MD) or at [gastromap.duckdns.org/docs.html?tab=sponsors&lang=en](https://gastromap.duckdns.org/docs.html?tab=sponsors&lang=en).

---

## 📄 Documentation & Governance

- [PRIVACY.md](PRIVACY.md) — Privacy & outbound connections table ([ES](PRIVACY_ES.md))
- [SECURITY.md](SECURITY.md) — Security policy & private reporting ([ES](SECURITY_ES.md))
- [CONTRIBUTING.md](CONTRIBUTING.md) — Contributing guide & license table ([ES](CONTRIBUTING_ES.md))
- [SELF_HOSTING.md](SELF_HOSTING.md) — Caddy, Traefik, NPM & `pg_dump` backup examples ([ES](SELF_HOSTING_ES.md))

## 📄 License

This project (web server, Docker, and landing page) is licensed under the GNU General Public License v3.0. See [LICENSE](LICENSE) for details.

> The [android-app/](android-app/) wrapper and official Google Play binary builds are governed by their own proprietary license in [android-app/LICENSE](android-app/LICENSE).
