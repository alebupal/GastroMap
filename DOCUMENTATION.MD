# GastroMap User Guide & Documentation 🍽️

Welcome to the official user, administration, and architecture guide for **GastroMap**, the private self-hosted collaborative platform for discovering, organizing, and sharing gastronomic recommendations with friends and family.

---

## 📋 Table of Contents
1. [Prerequisites](#1-prerequisites)
2. [Quick Docker Deployment](#2-quick-docker-deployment)
3. [Initial Setup & First Admin](#3-initial-setup--first-admin)
4. [Modules & Features](#4-modules--features)
5. [Private Groups & Invitations](#5-private-groups--invitations)
6. [Interactive Map & Geolocation (PostGIS)](#6-interactive-map--geolocation-postgis)
7. [Import, Export & Backups](#7-import-export--backups)
8. [Multi-language System (i18n)](#8-multi-language-system-i18n)
9. [Security & Access Control](#9-security--access-control)
10. [Technical Architecture & Scalability](#10-technical-architecture--scalability)
11. [Frequently Asked Questions (FAQ)](#11-frequently-asked-questions-faq)

---

## 1. Prerequisites

- A server, mini-PC, NAS, or VPS running **Docker Engine** (24+) and **Docker Compose**.
- 512 MB minimum free RAM (1 GB recommended).
- Available host port:
  - `3000` (or your mapped external port, e.g. `3007:3000`).
- Optional: A reverse proxy such as **Nginx Proxy Manager**, **Traefik**, or **Caddy** for automated SSL/HTTPS.

---

## 2. Quick Docker Deployment

The recommended production deployment uses `docker-compose.yml`:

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
      SESSION_SECRET: ${SESSION_SECRET:-your_super_secret_string_minimum_32_characters}
      PORT: 3000
    depends_on:
      db:
        condition: service_healthy
```

Start containers in the background:
```bash
docker compose up -d
```

Access via browser at `http://YOUR_SERVER_IP:3007` or through your configured domain.

> **Prefer managed PaaS hosting without your own VPS?** Check [docs/ONE_CLICK_DEPLOY.md](docs/ONE_CLICK_DEPLOY.md) to deploy GastroMap on Zeabur or Render (using `render.yaml`) with PostgreSQL + PostGIS.

---

## 3. Initial Setup & First Admin

When launching on a clean database:

1. The application automatically redirects to `/setup`.
2. Configure your primary **Administrator Account**:
   - Full Name.
   - Username (`@username`).
   - Email address.
   - Password (hashed internally using **Argon2id**).
3. Once completed, **Open Public Registration (`/register`)** is enabled by default so anyone can create an account with their own **Personal Map** and create or join friend groups. If you prefer a closed instance, you can switch to **Invite Only** at any time from `/admin > Settings > Registration Mode`.

---

## 4. Modules & Features

### 🍽️ Gastronomic Explorer (Main View - Stitch UI/UX Design)
- **Unified Search, Command Palette (`Ctrl+K` / `⌘+K`) & Inline Action Pills**: Live search field with a `⌘K` button to launch the keyboard-navigable command palette (`↑`/`↓`, `Enter`, `Esc`), clear button, and inline quick action pills (`🎯 Assistant`, `🎲 Random`, `📦 Import`, `📍 Near me`, and prominent `➕ Add place`).
- **Segmented Experience Status Bar (Row 1) & Shareable Views**:
  - `🌐 All`: Global catalog filtered by user access.
  - `⭐ Favorites`: Starred places for instant recall.
  - `🕒 Want to go`: Wishlist of restaurants to visit.
  - `✅ Visited`: Places you have already attended.
  - `✨ To discover`: Places in the catalog you haven't visited yet. (Both *To discover* and *Visited* can be combined simultaneously with *⭐ Favorites* and *🕒 Want to go* on desktop, mobile, and the Assistant).
  - Active filter chip with quick dismiss (`✕`), **«Share view»** button (copies the live URL synced with active filters `q`, `city`, `country`, `price`, `exp`, `occ`, `tag`), and `💾 Save` filter button.
- **Offline Write Queue & Automatic Sync**:
  - When offline or on unstable connections, you can still toggle favorites, update personal statuses (`Want to go` / `Visited`), and save private ratings or notes.
  - Pending mutations are stored in a persistent local queue (`IndexedDB`), surfaced via a discreet status banner, and automatically flushed in order when connectivity returns (or manually via `Sync now`).
- **Segmentation Filters (Row 2)**:
  - `Countries (195+)` and `Cities`: Searchable dropdown selectors.
  - `Price Ranges`: Segmented pills for explicit brackets (`< 20 €`, `20-30 €`, `30-40 €`, `> 40 €`).
  - `Minimum Rating`: Quick filter (`★ 7+`, `★ 8+`, `★ 9+`) inside the animated `+ Filters` panel, alongside categories and gastronomic tags (8 default plans customizable with emojis or **Material Symbols** icons in `/admin > Taxonomy`).
  - `Dining with friends`: Pick which users you're going out with (in `+ Filters` or the Decision Assistant / Mobile Filters) and choose from 11 modes with live descriptions (*Pending or untried*, *Everyone wants to go*, *Someone wants to go & untried*, *Someone wants to go even if visited*, *Someone's favorite*, *Everyone's favorite*, *Someone's favorite & new for others*, *Highly rated by someone (8+)*, *Tried by some & new for others*, *Visited by everyone*, or *Added by the group*). Works seamlessly with **🎲 Random Pick** and the map.
  - `Saved filters («My filters»)`: Save any active filter combination (countries, cities, towns, occasions, tags, prices, minimum rating, experience status, dining with friends, spaces, closed places, radius, and sorting) and reapply it in one click on desktop or mobile.
  - `⏰ For right now` & `💎 Group gems`: One-tap shortcuts to auto-filter occasions for the current time of day or uncover places rated 8+ by teammates that you haven't tried yet.
  - **Actionable Empty State**: When a filter combination yields 0 results, clickable chips let you remove any single active filter without resetting the entire search.
- **Stitch-styled Place Cards**:
  - Restaurant initials avatar, address with pin and **one-tap copy address button**, emerald price badge, and interactive favorite heart (`favorite`).
  - **Grouped branches & per-branch map locator**: When a restaurant holds multiple grouped locations (`📍 N locations`), clicking **Map** opens a selector to zoom straight to any specific branch or choose **«View all locations»** to fit every pin in Leaflet.
  - Horizontal collection action buttons (`Want to go`, `Visited`, `My note`) with tactile micro-interactions and a **gentle post-visit reminder («How was...?»)** to rate `1`–`10`, save a quick private note in one tap, or **dismiss all** pending prompts at once for visited places without a rating.
  - Card footer with author badge (showing `👻 @usuario_eliminado` for preserved contributions from deleted accounts) and complete actions (`Comments`, `Compare`, `Map`, `Google Maps`, **WhatsApp/Instagram share, copy text, or HMAC-signed public card link `/p/[id]` with Open Graph preview without exposing private notes or comments**, `Edit`, `Delete`).
- **«✨ For you (Your taste)» Sorting**:
  - Alongside date, rating, price, and distance sorting, **For you** scores places against your favorite, top-rated, and visited plans, tags, price brackets, and cities—surfacing matching unexplored venues first with a live taste summary banner.
- **Synced Interactive Map**:
  - Floating top-right badge displaying live count and a subtle radar pulse ring on the selected pin.
  - Default **«Scroll list»** mode on mobile for smooth scrolling without getting trapped inside the map.
  - **«🔍 Search this area»** floating button when panning or zooming the map to filter the list to the visible viewport.
  - **Map toolbar**: Layer switcher (**Streets** and **Satellite**), **«Pin point»** anywhere on the map for radius search without GPS (plus a direct **«Add place here»** shortcut opening `/new` with pre-filled coordinates), **«Fit all»** / **«My location»** buttons, color legend, and **Fullscreen** mode.
- **Micro-Interactions, View Transitions & Modern Pagination**:
  - Smooth Light/Dark switching via the **View Transitions API**, sliding pill indicators on segmented controls, animated KPI counters, growing progress bars, shimmer skeletons, and circular pagination with custom dropdown selectors (`CustomSelect`), all respecting `prefers-reduced-motion`.
- **Contextual Help & «❓ How it works» Quick Guide**:
  - Header `?` button (and mobile menu option) opening a 4-card visual summary covering **Spaces**, **Deciding where to go**, **Map tools**, and **Lists & Guides**.
  - Interactive `?` tooltips on key controls (*«✨ For you»*, *«Dining with friends»*, and *My lists*), a guided empty state when a space has zero places, and a mobile share-target tip in `/new`.

### 📱 Optimized Mobile Experience (Stitch Design)
- **Compact Header, Fixed Bottom Navigation (`MobileBottomNav`) & Dynamic Status Bar**: Thumb-friendly navigation (`Explore`, `Add`, `Stats`, `Menu`), top search trigger on the home catalog for the command palette, scroll-preserving mobile menu anchored above the bottom bar, touch-friendly anti-zoom inputs on mobile, and **mobile status bar color (`theme-color`) automatically synced** with the active light or dark theme.
- **Map + Overlapping Bottom Sheet & Swipe-to-Close Modals**: Pill search bar with inline filter toggle and orange `List / Map` switch, horizontal **saved filters** strip and quick chips with counts, rounded catalog panel directly beneath the map, and **all user modals unified as bottom-sheets with a top drag handle and native swipe-down dismissal**.
- **Bottom Floating Card & Synchronized Jump**: Tapping any pin on the mobile map opens a floating summary card without duplicate overlapping map popups, displaying price, name, direct Google Maps directions (`🗺️ Directions`), and full details trigger. Tapping *"Full details →"* automatically navigates to the exact pagination page, switches views, and scrolls smoothly to the target card with a golden highlight ring.
- **Floating «Back to Top» Button**: Subtle circular button with glassmorphism styling positioned above the mobile bottom bar that tracks both window and inner list scrolling for instant one-tap return to the top.
- **Smart Pagination, Combinable View Modes (`List` / `Grid` + `Compact`), Wide Catalog & Map Sync**: Switch instantly from the desktop sticky explorer bar or mobile panel between **List view** or **Grid view** (**2 columns on mobile** and up to **4 columns** on desktop) with an **exploration progress micro-bar**, pair either layout with **Compact view** (**Compact List** or **Compact Grid**), or toggle **Hide map** on desktop for a full-width catalog. Cards support **clickable occasions, `#tags`, and cities** for one-tap filtering, status-coded left borders, color-scaled price badges, category avatars, comment badges/group rating averages in dense modes, and live map-pin highlighting (paired with pin hover **name tooltips** and a **no-API-key Dark map layer** that automatically follows the app's light/dark theme). View settings, map visibility, Satellite choice, and page size (`5`, `10`, `20`, `50`, or `All`) are automatically saved in `localStorage`.

### 🎲 Decision Assistant & Random Pick
- **🎲 Random Pick (Roulette, 1v1 Bracket & Full Evening)**: Automatically picks a restaurant among currently filtered results in **Roulette** mode, **🥊 1v1 Bracket** elimination rounds (up to 8 filtered candidates), or **🌙 Full evening** mode (chains 2 or 3 nearby spots across consecutive occasions such as *Tapas → Dinner → Drinks* with leg distances, Maps route link, and WhatsApp share), skipping closed places and low-rated spots by default.
- **Decision Wizard**: Step-by-step guidance defining budget, mood, country, city, distance radius, visit state, **filtering by list / guide**, and a **«New to everyone in group»** filter (`?untriedGroup=1`).

### 💬 Collaborative Comments, Ratings & Detail Modals
- **Unified Comments & Private Note**: The comments modal brings together community reviews and your private note (visible only to you) with animated tabs (`All`, `Private`, `Community`), inline editing of your private note, and a mobile-friendly collapsible composer. Administrators can edit or delete any comment for moderation or fixes (tracked in the audit log).
- **«What to order» (Standout Dishes with Upvotes)**: Inside each venue's detail modal and as a compact pill on cards (list & grid), members can recommend signature dishes and upvote them (`👍`). You can also search by dish name or filter by **«With standout dishes»** inside *Filters*.
- **Private Rating (`My rating`, 1 to 10)**: Dedicated quick modal to score any restaurant from 1 to 10.
- **Multi-Branch Venue Cards**: Grouped restaurants show a **`📍 N branches`** pill to expand all addresses, copy them, or choose which branch to navigate to from **Directions**. Inside *Edit place*, manage secondary locations (add, remove, or promote any branch to primary), with every branch rendered on the Leaflet map.
- **Quick Actions & `⋮` Menu**: Each card displays **walking and driving ETA estimates** whenever distance is active, clear footer actions (`Comments`, `Compare`, `Map`, a `Directions` dropdown with **Google Maps**, **Apple Maps**, **Waze**, and **Copy coordinates**, plus `Share` dedicated exclusively to **WhatsApp**, **Instagram**, public link, and copying details) alongside a sectioned `⋮` menu (**Organize**: **Save to list**, **Add to `.ics` calendar**, and **Copy / move to another space…**; **Discover**: **Find nearby places** within 1 km and **Search on Google**; **Manage**: `Edit`, **Mark perm. closed / Reopen**, and `Delete`).
- **«⚠️ Permanently Closed» Status**: Mark any restaurant as permanently closed from its `⋮` card menu or *Edit place* dialog. Closed places are hidden by default from the catalog, map, and *Random Pick*, and can still be reviewed anytime by checking **«Show permanently closed places»** inside *Filters* (`?closed=1`).
- **Adding Places (`/new`)**:
  - **Destination Space Banner**: Displays *«Adding to…»* at the top with a quick selector (required when viewing *All my places*).
  - **Detect, Import & Add as Extra Address**: If the venue already exists in another accessible space, offers to import its basic details; both live while editing `/new` and upon saving, the matcher checks Maps links, brand base names, and close proximity (`<= 120 m`) across main places and existing secondary branches (`place_locations`), allowing you to click **«Add as extra address»** to append the address inside the existing venue (sharing notes, comments, statuses, tags, and lists) or save it separately.
  - **Google Maps URL Validation**: Warns if a pasted URL is not a Google Maps link, offering **Remove link** (use coordinates only) or **Keep anyway** (the card still opens Maps via coordinates).
- **Side-by-Side Comparator (`⚖️`) & WhatsApp Share**: Compare up to 3 places at once and use **💬 Send to WhatsApp**, **Copy**, or **🗳️ Create poll** right from the comparator footer to share the shortlisted spots or launch a vote immediately.
- **Live Group Polls (`🗳️ Vote`) & Recent Activity (`🔔`)**:
  - Inside shared groups or *All my places*, tap **🗳️ Vote** (with live open-poll counter badge) to create live «Where are we going today?» polls (2–8 venues, single or multiple choice), get an immediate **Send to group WhatsApp** prompt right after creation, use **«🎲 Break tie randomly»** when options tie, copy a cross-space direct poll link (`/?poll=<id>`), or export any option to your calendar (`.ics`). You can also start a poll straight from *Filters* (when 2–8 group places match), *Random Pick*, or the *Comparator*.
  - Tap the header bell icon (`🔔`, with unread badge dot) or *Group activity* in the user menu to browse a chronological timeline of recent group places, comments, and polls, jumping directly to any entry.
- **Personal Stats (`📊 Stats`), Passport & «Wrapped»**: Filter your KPIs, **exploration progress** bar (*To discover* & `% visited`), the **🧭 Passport** tab (conquered countries/cities + friendly **Group Leaderboard** with awards and member comparison table), the **🍽️ Top dishes** ranking with the workspace's highest-voted dishes, and annual summary by **All my places**, **Personal Map**, or any **group**, plus a collapsible **My groups** breakdown.

### 🔖 Shareable Lists & Collections (Personal Guides)
- **Themed Organization, Bulk Table & Auto-Updating Lists**: From the user menu (*My lists & guides*) or via `⋮ > Save to list` on any place card, organize places into themed collections such as *“Tapas tour in Granada”*, *“Tenerife trip”*, or *“Special dinners”*. For trips or large collections, use the **«To list»** button in the explorer to add all filtered places at once (creating a public guide on the fly, optionally as **⚡ Auto-updating** so any future matching place is added automatically), or open **«Manage places (Table)»** and **«Edit filters»** inside any list to batch add/remove venues or tune dynamic rules.
- **Stop Ordering, Map Filter, Offline Travel Mode, Direct Exports & Trip Itinerary**: Inside *My lists & guides*, filter the **main map explorer by any list** (with route polyline), **prepare any list for offline travel** (caching stops and venue details with progress feedback), **duplicate a list**, **download its PDF** directly (even for private lists), or export the **entire trip as a single `.ics` calendar**, open **«Open route in Maps»** (full or per day), reorder stops (`↑`/`↓`), **sort by proximity**, or tap `📅` on any stop to assign a trip day and note.
- **Read-Only Public Link (`/guide/[slug]`) & Explore Directory (`/explore`)**: Toggle any list to **Public** to generate a shareable link (copy, QR, day-grouped PDF, **Trip `.ics`**, or WhatsApp share). Its map draws the **route polyline** connecting visible stops alongside the **local trip checklist**, **Day-by-day itinerary / Full list** switcher, **day filter pills**, **▲ Up** upvote button, **«Save to my GastroMap»** (full guide), and **«Add to my map»** inside each restaurant card to choose between your Personal Map or any shared group. When enabled by an administrator under `/admin > System & Audit > General & Access`, the **🧭 Explore (`/explore`)** directory lets users browse all public lists sorted by **🔥 Trending**, **🕒 Recent**, or **🏆 Top voted** across **Today / This week / This month / This year / All time** and **import them straight into their group**.

---

## 5. Independent Spaces, Friend Groups & Personal Map

GastroMap organizes places into **100% isolated spaces**, so every group of friends works like its own dedicated app without mixing places or member lists across groups:

- **Header Workspace Switcher**:
  - **🏠 My Personal Map**: Strictly private space visible only to you (`group_id = NULL`).
  - **🍻 My Friend Groups**: Independent collaborative spaces (with custom name, emoji, description, and an automatic **quick search input** when you belong to more than 5 groups). When creating a group, choose **empty**, **8 default plans**, or **clone taxonomy** from another group.
  - **🌍 All my places**: Combined read view bringing together your Personal Map and all your groups, displaying each card's space badge and enabling the **Spaces** filter.
- **Copy or Move Places Across Spaces**: From `⋮ > Copy to another space…` (single) or `/admin` and `/group-admin` tables (bulk), copy or **move** places to another group or Personal Map. Duplicate detection lets you choose **Keep both** (`(copia)`), **Replace existing**, or **Skip**, with a 10-minute **Undo**.
- **Group Invitation Links & Join Requests (`/groups/join/[token]`)**:
  - Generate shareable links with **configurable expiry** (7 days, 30 days, or never-expiring), **usage limits (`maxUses`, defaulting to 1 single use)**, and **early revocation**, automatically invalidating links after redemption.
  - Enable **«Invite links require administrator approval»** so new joiners wait in a pending queue inside `/group-admin > Members` until approved or rejected.
  - New users opening an invite link can **sign up directly inside the group invitation page** (even when public registration is disabled, with no second invite link required), creating their account and Personal Map in one step. Sharing the invite on WhatsApp, Telegram, or iMessage automatically renders a rich **Open Graph preview card (`1200×630`)** with group name, inviter, and member/place counts.
- **Roles & Permissions (Built-In Legend)**:
  - **Global roles:** `SUPERADMIN` (first user created at `/setup`, full platform control) and `USER` (subsequent accounts with their private Personal Map).
  - **Per-group roles:** `CREATOR` (primary owner, can transfer ownership or delete the group), `GROUP ADMIN` (manages members, join requests, taxonomy, places, trash, and API), and `MEMBER` (adds places, comments, and tracks visits).
- **Per-Group Administration Panel (`/group-admin`) & Author Moderation**:
  - Group admins access `/group-admin` to manage **Group Statistics**, **Places** (bulk copy/move, **multi-place branch grouping/merging**, **Data health** with **«Potential duplicates»** and **«Same name»** filters plus persistent **Dismiss / Restore**, and **30-day Trash**), **Members, Join Requests & Invites** (with reliable QR codes), **Group Plans & Tags** (collapsed by default and featuring **smart & batch duplicate tag merging**), and **Settings** (**Export entire group**, **own encrypted Google Places API key**, and group deletion).
  - If a member leaves a group, their places and comments stay intact in the group. When deleting an account in `/admin > Users`, superadmins can preserve contributions under a **`👻 @usuario_eliminado` ghost account**, reassign them to each group owner, or purge them; admins can also **choose or reassign the author** when **adding (`/new`)** or editing any place or comment.
  - The global `/admin` dashboard remains exclusively for the instance **Superadministrator**.

---

## 6. Interactive Map & Geolocation (PostGIS)

- **PostGIS Geospatial Engine**: Stores coordinates as native `geography(Point, 4326)` with spatial index acceleration.
- **«Near me» Distance**: Calculates real-time distance using the Haversine formula on client and PostGIS on server.
- **Dynamic Spatial Clustering**: Clustered bubbles for high-density restaurant areas.
- **Zero-Cost Tiles, Auto Dark Mode & Tooltips**: Switch between **Streets (OpenStreetMap)**, **Dark** (automatically synced with the app's light/dark theme, zero API keys or billing), and **Satellite (Esri)** from the layer picker, with **hover name tooltips** on map pins and live marker highlighting when hovering cards.
- **Smart Maps Parser & Preventive Duplicate Guard**: Follows shortened redirects (`maps.app.goo.gl`, `g.co/kgs`, `share.google`), Apple Maps URLs (`maps.apple.com`), or raw pasted coordinates (`40.4168, -3.7038`), extracts true coordinates and venue details, and generates a canonical Google Maps link. Before saving in `/new`, the server checks for existing matches in the target space (by Maps link/Place ID, name + wider GPS tolerance, street address, or city) and requires explicit **«Save anyway»** confirmation to prevent accidental duplicates.

---

## 7. Import, Export & Backups

In the **Import / Export** modal (`📦`):

### 📤 Export Formats
- **PDF (PDF 1.4 Standard)**: Native, dependency-free generator producing a printable A4 catalog with Helvetica typography, running headers, direct Google Maps link (`[View on Google Maps]`), clean price ranges, and dynamic pagination.
- **JSON**: Full structured data dump with tags and categories.
- **CSV**: Spreadsheet friendly format.
- **GeoJSON**: Standard GIS spatial format.
- **KML**: Google Earth / My Maps compatible.
- **GPX**: Waypoint format for Garmin, OsmAnd, or GPS devices.

### 📥 Import Formats
- Import `.json`, `.geojson`, `.kml`, `.gpx`, and `.csv` files (including **Google Takeout / Google Maps** exports in Spanish or English, automatically stripping UTF-8 BOM and recognizing accented headers such as `Título`, `Nota`, `Comentario`, `URL`, and `Etiquetas`) with automatic space-level deduplication by Google Maps URL or normalized name and interactive preview.
- **Bulk Link Pasting (`maps.app.goo.gl`, `share.google`, `maps.apple.com` & coordinates)**: Inside *Import*, paste up to 20 links or coordinate pairs at once to resolve their venue names, coordinates, and canonical Google Maps URLs before deduplicated batch import.
- **Downloadable Complete Sample Templates**: The import tab includes direct 1-click downloads for realistic, fully structured example documents in all 5 accepted formats (`JSON`, `CSV`, `GeoJSON`, `KML`, `GPX`), making it easy to verify the expected format before importing.
- **Occasions & Tags Auto-creation**: When importing places with categories or occasions, the system automatically registers them in the `occasions` and `tags` tables, ensuring filters and selectors are synchronized.
- **Automatic Linkification (LinkifiedText)**: Any URLs present in notes or comments are automatically rendered as secure clickable links.

### 🛡️ Backups and Advanced Administration (Admin `/admin`)
- **Dedicated Scalable 5-Section `/admin` Dashboard & Full Pagination**: The Superadmin dashboard lives on its own protected `/admin` route with a persistent desktop sidebar (and mobile drawer) organized into 5 clear sections: **Overview** (KPIs + Top active groups), **Groups** (paginated directory with 1-click `/group-admin` shortcuts), **Users** (accounts + reusable Platform Invites sub-tab, «Groups & roles» modal, safe deletion with reassignment, and permissions legend), **Places** (global moderation with Space/Group filter, bulk copy with conflict resolution, **Data health with multi-branch grouping and Dismiss/Restore**, and **paginated Trash**), and **System & Audit** (General & Access with API quotas, Demo Data, and Audit Log sub-tabs). All admin lists remember your chosen page size (`5`, `10`, `20`, `50`, or `All`) in local storage.
- **Clear Roles with Built-In Legend**: The first user created in `/setup` is a **SUPERADMIN** (full platform control). Subsequent users sign up as **USER** (with their private Personal Map) and become **CREATOR** or **GROUP ADMIN** only for groups they create or are promoted in. Both `/admin > Users` and `/group-admin > Members` feature a collapsible role legend explaining each permission level.
- **Automatic Default Credentials Alert (`admin / admin`)**: Whenever auto-resetting demo mode is disabled and the `admin` account still uses the default password, `/admin` highlights a priority warning banner with a direct shortcut to Users.
- **Real-Time Global Analytics**: 6 KPI cards, 30-day activity pulse banner, top contributors ranking, popular places grid, and distribution bars across cities, plans, prices, and tags.
- **Bulk Places Backup**: Checkbox selection in admin table to export JSON backups of selected places.
- **Generic Demo Pack & Auto-Resetting Demo (with tamper lock)**: Inside `/admin > System & Audit > Demo`, populate or selectively delete the full showcase environment (**4 complete groups**: `Grupo Demo Gastro`, `Ruta Gastronómica España`, `Viajeros Foodie & Brunch`, and `Mesa Especial & Vinos` with **41 venues**—multi-branch cards, a closed spot, a Data Health merge pair, and 1 recoverable Trash item—, Personal Maps for `admin` & `demo`, **7 public guides across different authors & spaces with staggered Up votes in `/explore`**, autolists, active invite links, a pending join request, open & closed polls, `demo / demo` & `*_demo` users, and `admin / admin`) without affecting your own places. You can also enable **Auto-resetting Demo** (every `30 min`–`24 h`) choosing between resetting the demo environment only or the **entire instance (public sandbox)**—ideal for open demos where visitors edit data, wiping custom changes and taxonomies back to the clean showcase dataset—while surfacing `admin / admin` and `demo / demo` autofill credentials on `/login`. To stop public `admin / admin` visitors from turning off auto-reset, deleting demo data, or overwriting the DB via backup/reset, set an Argon2id-hashed **Master lock PIN** right in the UI (recoverable via `docker compose exec app node scripts/reset-admin-password.mjs --unlock-demo`) or lock it permanently on the server via `DEMO_AUTO_RESET_LOCKED=true` / `DEMO_AUTO_RESET_ENABLED=true` in `.env`.
- **Public «Explore Lists» Toggle (`/admin > System & Audit > General & Access`)**: Allows administrators to show or hide the `/explore` public directory on demand (disabled by default for small private instances).
- **Docker CLI Superadmin Password Recovery**: Recover lost admin access directly from the container using `docker compose exec app node scripts/reset-admin-password.mjs --password "YourNewSecurePassword"` (or `--list` / `--generate`), re-activating the admin account and revoking old sessions.
- **Static Landing (`landing/`), List Viewer (`view.html`), SEO & Dual Domains**: GastroMap ships a redesigned standalone showcase page (featuring the **Standard Android vs. Self-Hosted** comparison table noting that **polls/voting are Docker-only**, the **How list sharing works** section, and the official **[Google Play](https://play.google.com/store/apps/details?id=com.alebupal.gastromap)** download link), full SEO assets (`sitemap.xml`, `robots.txt`, JSON-LD, `favicon.png`, `og-image.png`, and `og-image.svg`), its own documentation viewer (`landing/docs.html`), and the **static list viewer (`landing/view.html`)** to open compressed `#hash` links or external JSON (`?src=`) without any server. Configure `NEXT_PUBLIC_LANDING_URL` (`LANDING_URL`), `NEXT_PUBLIC_APP_URL`, and `SERVER_ACTION_ALLOWED_ORIGINS` to serve the indexable landing on `https://gastromap.duckdns.org/` and the `noindex`-protected app on `https://demo.gastromap.duckdns.org/` (cross-linked from every web app footer). Inside the web app, `/docs` always reads the local Markdown files packaged in the instance.
- **Story PNG Export (`1080×1920`) & Standard `.gastromap` Format**: From **My Lists** and **public guides (`/guide/[slug]`)**, you can generate vertical cards ready for Instagram Stories / WhatsApp (`Warm`, `Dark`, and `Light` themes with an optional QR code), download the portable `.gastromap` file, or copy a **Serverless link (`view.html#hash`)**.
- **Danger Zone — Reset Application**: Administrative wipe clearing all places, comments, groups, invitations, and collaborator accounts while preserving the current administrator account.
- **Full Database Backup & Restore**: One-click full JSON database export and restore from **Admin Dashboard > Settings > Backup** with audit logging (works seamlessly even on fresh `/setup` installs while preserving your active admin session and all relational IDs).
- **Log in as User (Secure Impersonation)**: From `/admin > Users`, administrators can click **«Log in as»** on any active account to experience GastroMap exactly as that user. A sticky top alert banner always shows the active account with a **«Log out»** button to return to `/admin`, logged in the audit trail.
- **Automatic Version & Update Alerts**: The app checks GitHub Releases (`/api/version`) automatically and shows an interactive header pill whenever a newer version is published. In `/admin > Settings`, you can view the installed version and trigger an immediate check with **«Check now»**.

---

## 8. Multi-language System (i18n)

- **Supported Languages**: Spanish (`es`) and English (`en`).
- **Header & Profile Selector**: Switch languages on the fly, persisted via secure cookie (`gastromap_lang`) and saved in user profile database (`users.locale`).
- **Spreadsheet Two-Way Sync**:
  - `src/locales/es.json` & `src/locales/en.json`.
  - `src/locales/translations.csv` (adding a language = adding a column).
- **CLI Commands**:
  ```bash
  npm run i18n:export   # Export JSON files to translations.csv
  npm run i18n:import   # Rebuild JSON files from translations.csv
  npm run i18n:check    # Audit missing translation keys
  ```

---

## 9. Security & Access Control

- **Argon2id Password Hashing**: Best-in-class cryptographic hashing resistant to GPU cracking.
- **In-Memory Rate Limiting**: Brute-force protection on `/login`, registration, and token validation.
- **Strict HTTP Headers**: CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, and Permissions-Policy.
- **Anti-SSRF Protection & Secure Cookies**: Shortened Google Maps URL resolution strictly validates official hostnames and blocks private/local IPs across redirects; `HttpOnly` cookies automatically enable `Secure` behind HTTPS reverse proxies (`x-forwarded-proto: https`).
- **Group Isolation**: Server actions verify group memberships before serving data.
- **Audit Logging (`audit_logs`)**: Permanent database audit trail of administrative changes.

---

## 10. Technical Architecture & Scalability

- **Single Source of Truth**: App version centralized in `package.json` consumed via `src/lib/version.ts`.
- **Visual Design & Identity (Stitch UI/UX)**: Interface powered by Plus Jakarta Sans typography, warm culinary palette, initials avatar badges, and segmented dual light/dark theme switcher.
- **Drizzle ORM & TypeScript**: Typed schema models and deterministic SQL migrations in `drizzle/`.
- **Offline PWA, Travel Lists & App Shortcuts**: Service Worker (`/sw.js`) with offline caching for application assets, visited pages, pre-cached offline trip lists, and map tiles (`gastromap-tiles-v1`), plus **home-screen quick shortcuts** on the installed app icon (`Add place`, `Random roulette`, `Active polls`, `My lists`).
- **Automated Tests**: Native test runner via `npm test` verifying i18n, Haversine formulas, security, and GPX output.

---

## 11. Frequently Asked Questions (FAQ)

### How do I bump the application version?
Change `"version"` in [package.json](package.json). Header, footer, API, and services update automatically.

### How can I add a new language?
Run `npm run i18n:export`, add a new column to `translations.csv`, run `npm run i18n:import`, and register the locale code in `src/lib/i18n/config.ts`.

### How does the Android app work in Local Mode vs. Server Mode?
- **Local Mode (offline)**: all your places, lists, standout dishes, and filters are stored directly on your device with no account or server required. Pasting or sharing Google Maps shortlinks (`maps.app.goo.gl`) resolves the name, address, coordinates, province, city, and suggested occasion with no API key needed. You can save or share a `.json` backup at any time (with a gentle reminder every 5 new places).
- **Server Mode**: from the avatar menu, connect the app to your self-hosted GastroMap server to unlock private groups, polls, activity feed, and public guides. Before switching, the app offers to export your local places as `.json` so you can import them later on the server.
- **Offline docs & native maps**: the full documentation (`/docs`) is bundled offline inside the app, and directions links open Google Maps or Waze natively on Android.
