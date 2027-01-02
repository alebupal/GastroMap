# Changelog GastroMap

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.9.15] - 2027-01-02

### 🌐 Web / Server (Docker)
- **QR & invitation fixes with redemption tracking (`GroupAdminDashboard.tsx`, `InviteManager.tsx`, `GroupsModal.tsx`, `groups.ts`, `auth.ts`, `schema.ts`, `migrate.ts`)**:
  - Fixed the QR button in Group Admin (`<InviteQrModal>` was accidentally mounted inside the *Settings* tab instead of outside tab conditionals).
  - Fixed unlimited (`maxUses === null`) and non-expiring (`neverExpires`) group invite handling, which previously behaved as single-use/expired after the first redemption and caused shared Open Graph preview images to show *expired invite*.
  - Added redemption tracking: `used_by_id` on `invitations` (*“Used by @username on MM/DD/YYYY”* in `/admin`) and `group_invitation_uses` table (showing the `@username` list under each group invite in both `/group-admin` and *My Groups*).
  - Added QR code button to platform invitations as well (`/admin` → `InviteManager.tsx`).
- **Top dishes in public guides (`lists.ts`, `PublicGuideView.tsx`)**: `getPublicGuideBySlug` now returns the top 3 recommended dishes (`topDishes`) per stop on `/guide/[slug]` and includes them on exported *Story* cards when there is no custom stop note.
- **Empty trash & custom confirmation dialogs (`ConfirmDialog.tsx`, `TrashPlacesPanel.tsx`, `PlaceCard.tsx`, `ListsModal.tsx`, `GroupPollsModal.tsx`, `InviteManager.tsx`)**:
  - Added reusable `<ConfirmDialog>` component (light/dark, `role="dialog"`, `aria-modal="true"`, `Escape` key closing) replacing native `confirm()` prompts when deleting places, lists, polls, revoking/deleting invites, and emptying trash.
  - Added *“Empty trash”* button with confirmation modal in `TrashPlacesPanel.tsx`.
- **Hidden mobile install banner on invite pages (`MobileInstallBanner.tsx`)**: suppressed on `/invite/*` and `/groups/join/*` so new users aren't distracted during signup or acceptance.
- **CodeQL security alerts & CI (`ci.yml`, `docker-image-*.yml`, `osm-suggestions.ts`, `ai/client.ts`, `ai/web-search.ts`)**:
  - Added `permissions: { contents: read }` to `.github/workflows/ci.yml` and bumped `docker/setup-buildx-action@v4` and `docker/login-action@v4`.
  - Kept `osm-suggestions.ts` search-bias coordinates in memory only (no `localStorage`).
  - Hardened URL origin/pathname reconstruction and `assertSafeAiUrl()` checks before `fetch` in `ai/client.ts` and `ai/web-search.ts`.

### 📱 Android App
- **Dialog & guide parity**: sharing the UI layer, the mobile app inherits the new `<ConfirmDialog>` modals, platform invite QR button, and *“Empty trash”* action.

### 🧭 Landing & Web Viewer (`landing/`)
- **Paid setup & support card (`index.html`, `script.js`, `styles.css`)**: new section below `#deploy` clarifying that the software is free/open-source and offering paid setup/support via Telegram and a JS-obfuscated email button (no plaintext address in static HTML) with a pre-filled template in `es`/`en`.
- **“Open route in Google Maps” button in serverless viewer (`view.html`, `view.js`)**: shown automatically whenever a shared list has 2 or more stops with coordinates.

## [0.9.14] - 2027-01-01

### 🌐 Web / Server (Docker)
- **Custom confirmation modal in Trash (`TrashPlacesPanel.tsx`)**: replaced the native `confirm()` prompt when permanently deleting a place with an integrated light/dark modal (`role="dialog"`, `aria-modal="true"`, `Escape` key closing). Also fixed the pagination total count when filtering trashed places.
- **Full-width mobile synonyms editor (`TaxonomyManager.tsx`)**: moved the synonyms editor below the tag row so the input spans the full card width with comfortable sizing and neatly aligned actions (`Suggest with AI`, `Cancel`, `Save`).

### 📱 Android App
- **Native dialog & text selection handle fix (`patch-android.mjs`)**: removed `android:background="@drawable/splash"` from `AppTheme.NoActionBarLaunch`, added `postSplashScreenTheme`, applied `setTheme(R.style.AppTheme_NoActionBar)` in `MainActivity.onCreate()`, and explicitly set `colorPrimary`/`colorAccent`/`colorControlActivated` (`#ea580c`) and `android:alertDialogTheme` across light, dark, and API 35+ styles.

## [0.9.13] - 2027-01-01

### 🌐 Web / Server (Docker)
- **Comprehensive security hardening (Audit Rounds 1 & 2)**:
  - Fixed IDOR in `mergePlacesAction` (enforcing trash check, personal-map owner check, and `canDelete` on the duplicate).
  - Hardened SSRF protection (`ssrf.ts`, `config.ts`): blocked hex IPv6-mapped IMDS (`::ffff:a9fe:*`), `0.0.0.0`, full link-local `fe80::/10`, fail-closed server-side DNS validation, and explicit `AI_ALLOWED_INTERNAL_HOSTS`.
  - Hardened rate limiting (`rate-limit.ts`, `ai.ts`, `users.ts`): `X-Real-IP` / `X-Forwarded-For` honored only when `TRUST_PROXY=true`, separated IP vs. account buckets, per-user rate limits on all AI actions and password changes.
  - Group permissions & locked demo: enforced `canEdit` on `groupIntoPlaceId`, active membership for creators in polls/quick notes/dishes, `canManageList` on list item mutations, key allowlist in `saveSettingAction`, true stream byte limit in `POST /api/admin/backup`, full `demoConfig.locked` guards, atomic SQL invitation claiming, session revocation on password/role change, and Gemini API key sent via `x-goog-api-key` header.
  - `docker-compose.yml`: added `no-new-privileges:true` to all services and required `SEARXNG_SECRET` for the `websearch` profile.
- **Data integrity & performance**:
  - Wrapped duplicate merges and poll mutations in `db.transaction`, migrating recommended dishes and votes without loss.
  - Optimized Leaflet (`MapView.tsx`, `PlacesExplorer.tsx`): eliminated unnecessary marker recalculations on hover, wired route polylines on lists/public guides, and replaced hard reloads on edit with `router.refresh()`.
  - Faster loading: migrated `Plus Jakarta Sans` to `next/font/google`, cached `hasUsers` in memory, capped SSR comment snippets, excluded trashed places from list/taxonomy/admin stats, paused poll polling on hidden tabs, and lazy-loaded PDF/Story/AI filter modules.
- **Features, UX & accessibility**:
  - Fixed AI natural search by city, hydrated city/price/tags from Quick Notes “Complete with AI”, added true batch saving (`createQuickNotesBatchAction`), quick search in Trash (`TrashPlacesPanel.tsx`), tags in AI list planner, and fixes in Indecision Mode (`RandomPickerModal.tsx`).
  - Centralized accessibility (`BottomSheet.tsx`): `role="dialog"`, `aria-modal="true"`, and `Escape` key closing across all modals.

### 📱 Android App
- **Google Play SDK 35/36 compliance & 100% offline**:
  - Resolved Google Play Console Edge-to-Edge warnings (`values-v35/styles.xml`, `SDK_INT < 35` guard, `SystemBars.insetsHandling: "disable"`).
  - Migrated to modern `OnBackPressedDispatcher` (preserving modal closing in Local Mode) and bundled `Plus Jakarta Sans` + `Material Symbols` locally with zero Google Fonts CDN dependency.
  - Enforced trusted origin checks (`isTrustedWebOrigin`) on `GastroMapFiles` and added safe download fallback for Android 7–9 (API < 29).
- **Full v3 backup, safe SQLite & native `.gastromap` opening**:
  - Full Local Mode JSON v3 export and restore: preserves places (with `id`, `notes`, `privateNotes`, `isClosed`, `extraLocations`, and dishes), lists (remapping IDs), saved filters, quick notes, occasions, and tags with synonyms.
  - Serialized SQLite write queue in `localSqlite.ts` with error notifications and complete migration of all persisted keys.
  - Native `.gastromap` file opening (`content://` and `file://`) directly from WhatsApp, Telegram, or Android file managers.
- **Dual parity & faster startup**:
  - Implemented real multi-location CRUD (`extraLocations`), `getTrashPlacesAction`, `bulkDeletePlacesAction`, `googlePlaceId` + local duplicate detection, `getUserStatsAction(year)`, `createQuickNotesBatchAction`, reactive `useSearchParams()`, and dynamic locale in Local Mode.
  - Split initial bundle: lazy-loaded `LocalGastroMapShell` and `en.json`, isolated `spanishProvincesMunicipalities.json`, and loaded `.md` docs on demand (`LocalDocsRoute` reduced from ~395 kB to ~24 kB).

### 🧭 Web Viewer (`landing/view.js`)
- Synced search input with map markers, preserved `dayLabel`, added `popstate` back-button support, synced language with the landing page, added 2 MB LZ / 5 MB local file guards (rendering large lists in memory without overflowing `#hash`), and added mobile bottom safe-area padding.

## [0.9.12] - 2026-12-31

### 🌐 Web / Server (Docker)
- **Settings security (`src/lib/settings-store.ts`, `settings.ts`, `places-api.ts`)**: `getSetting` is no longer exported as a public Server Action (moved to an internal server-only module) and `google_places_api_key` is encrypted at rest with AES-256-GCM (`enc:v1:`).
- **Multi-space isolation in lists (`src/lib/actions/lists.ts`)**: `createListAction`, `togglePlaceInListAction`, `addPlacesToListAction`, and `syncListPlacesAction` enforce space ownership and permissions; `canReadList`/`canManageList` require active group membership for private groups.
- **Platform-aware mobile install banner (`MobileInstallBanner.tsx`, `UserHeader.tsx`)**: on mobile browsers (hidden on desktop, standalone mode, and inside the native Android app), displays a unified dismissible warm-gradient banner with a `×` button:
  - **iOS (iPhone / iPad)**: guides users to install GastroMap to the Home Screen (*Share → Add to Home Screen*).
  - **Android (browser)**: shows a direct **Google Play** link to download the free native app with offline mode.
- **Progressive infinite scroll in Changelog (`DocsViewer.tsx`)**: `/docs?tab=changelog` now displays the **8 most recent versions** first and automatically loads more as you scroll down (plus a manual *“Load more versions”* fallback button).
- **Simplified *“Link”* button & Android alignment (`ListExportActions.tsx`, `ListsModal.tsx`)**: hidden on **Web / Server** (which already has real server-hosted public links); kept in **Android Local Mode** renamed to ***“Link”*** (with tooltip, `?` help note, and clearer toast) and aligned the ***“Share”*** button cleanly to the left.
- **Generic *Share* button alongside WhatsApp (`clipboard.ts`, `ListsModal.tsx`, `PublicGuideView.tsx`, `PlaceCard.tsx`, `ComparePlacesModal.tsx`, `RandomPickerModal.tsx`, `GroupPollsModal.tsx`)**: new `shareOrCopy()` helper that opens the native share sheet (Telegram, Instagram, email, etc.) with clipboard fallback on desktop browsers.

### 📱 Android App
- **Local Mode parity & fixes (`android-app/src/shims/actions/places.ts`, `export-import.ts`)**:
  - `createPlaceAction` now reads `"occasions"` (instead of `"occasionIds"`), normalizes tags, infers `country`, defaults price to `"???"`, and navigates back to the map (`/?focus=...`) after saving.
  - `updatePlaceAction` now supports `isClosed`, allows clearing categories/tags, and updates `country`/`updatedAt`.
  - `parseUrlAction` no longer passes `googleKey` as `overrideKey`, restoring Google Places caching and monthly quota protection.
  - `resolveBulkMapLinksAction` aligned with the server contract (`rawText: string` → `{ items, failedCount, totalLinks }`).
- **GitHub Actions APK startup fix (`patch-android.mjs`)**: injects `com.google.android.gms.ads.APPLICATION_ID` from `process.env.ADMOB_APP_ID` or Google's official test App ID fallback to prevent `IllegalStateException` on launch.
- **Ads stay disabled when building the AAB/APK (`generate-runtime-config.mjs`)**: the `runtime-config.js` generator now emits `adsEnabled: false` by default (re-enable with `ADS_ENABLED=true`), so `npm run prepare:config` no longer turns AdMob/RevenueCat back on at build time.
- **Progressive loading in offline Changelog (`LocalDocsRoute.tsx`, `DocsViewer.tsx`)**: since Local Mode shares `DocsViewer`, the offline *Changelog* tab also loads older versions progressively on scroll.
- **Large-list guard & tip in Local Mode (`ListsModal.tsx`)**: opening *Share* checks the URL limit (`MAX_HASH_PAYLOAD_CHARS`) automatically; when exceeded, it disables *WhatsApp*, *Share*, and *Link* and highlights a warning with a clickable `.gastromap` export button and direct web viewer link.
- **Simplified image labels & *Story* cancel fix (`es.json`, `en.json`, `share-card-image.ts`)**: *“Story PNG”* → *“Story”*, *“Download image (PNG)”* → *“Download image”*, and prevented unwanted fallback download when the user cancels the native share sheet (`AbortError`).
- **Hidden *“Enable read-only public link”* checkbox in Local Mode (`ListsModal.tsx`)**: only applies to Web / Server mode.

## [0.9.11] - 2026-12-31

### 🌐 Web / Server (Docker)
- **User menu (`UserHeader.tsx`)**: automatically hides the *“GastroMap Ad-Free”* entry when ads are disabled in the Android app (`adsEnabled === false`).

### 📱 Android App
- **100% free & ad-free app (`android-app/public/runtime-config.js`, `android-app/public/monetization-bridge.js`)**:
  - Added a reversible `"adsEnabled": false` kill-switch in `runtime-config.js`.
  - When disabled, `monetization-bridge.js` skips AdMob initialization, UMP consent prompts, banners, and RevenueCat, treating `isAdFree = true`.

### 🏠 Landing & Documentation
- **Removed active ad & paid-plan references (`landing/index.html`, `landing/script.js`, `landing/terms.html`, `landing/privacy.html`, `PRIVACY_ES.md`, `PRIVACY.md`, `DOCUMENTACION.md`, `DOCUMENTATION.md`)**: removed all active mentions of AdMob, RevenueCat, `gastromap_plus_*` subscriptions, banners, and paid plans across the landing site and privacy docs.

## [0.9.10] - 2026-12-30

### 🌐 Web / Server (Docker)
- ***My filters* dropdown with natural-language summary & search (`ExplorerSavedFiltersBar.tsx`, `saved-filter-criteria.ts`, `PlacesExplorer.tsx`)**:
  - Replaced the row of saved filter chips with a single **`My filters [N] ▾`** button next to **`Filters ▾`** on desktop (saving a full row), opening a vertical `gm-popover-in` list.
  - Each saved filter shows a **natural-language summary** below its name (`summarizeSavedFilterCriteria`, e.g., *"Granada · €€ · #tapas · Want to go"*), with an automatic **search input** once there are 4+ saved filters.
- **Closed places sorted last & interactive pill (`explorer-filters.ts`, `PlacesExplorer.tsx`)**:
  - When shown, permanently closed places are always sorted at the bottom while preserving the active sort order for open places.
  - New eye-icon toggle pill next to the counter (`visibility_off` / `visibility`): **`1 closed`** / **`Hide closed (1)`** (fixed `{count}` interpolation).
- **Cleaner mobile Explorer & header (`MobileFilterBar.tsx`, `UserHeader.tsx`, `HorizontalScroll.tsx`)**:
  - Row 1 pairs a wider search bar with a circular **`Filters`** (`tune`) button on the right; Row 2 is a single horizontal carousel with **dynamic fade edges on both sides** (`edgeFade`); Row 3 is fixed with no horizontal scroll (**`My filters`**, **`Near me`**, **`Decide`**, and a circular **`Organize`** icon button).
  - Reordered **`Want to go`** before **`Favorites`** on desktop and mobile.
  - Clarified desktop labels: **`Filters ▾`** (quick bar toggle) vs. **`More filters`** (full modal).
  - Widened the mobile workspace switcher (`flex-1 min-w-0`) so long group names fit comfortably.
- **Visual unification, sheets & animations (`globals.css`, `BottomSheet.tsx`, `ThemeToggle.tsx`, `LanguageSelector.tsx`, `AdminUserMenu.tsx`, `ListsModal.tsx`, `ExplorerBanners.tsx`, `AdminDashboard.tsx`)**:
  - **Circular view transition** when toggling light/dark theme (`startViewTransition` + `clip-path`, respecting `prefers-reduced-motion`).
  - Smooth exit animations (`gm-sheet-out` / `gm-backdrop-out`) on `DraggableSheet`, `gm-panel-reveal` on desktop quick filters, and reactive `gm-pop` on counters/badges.
  - **Language selector** now opens as a mobile bottom-sheet (with search when > 6 languages).
  - **Mobile user menu** adds a close `×` button and displays **`Light | Dark`** labels in `ThemeToggle`.
  - Removed the redundant bottom **`Close`** footer in *My lists & guides* (`ListsModal.tsx`).
  - Unified warm gradient and circular `×` button across `ExplorerBanners.tsx` and `AdminDashboard.tsx` alerts.

### 📱 Android App
- **Share from Google Maps while app is open (`patch-android.mjs`, `App.tsx`)**:
  - In **Server Mode**, `MainActivity` now navigates directly to the allowed server host (`<origin>/new?url=...`) on warm-resume `ACTION_SEND` intents.
  - In **Local Mode**, added a `visibilitychange` listener to flush pending share/deep-link intents when returning to foreground.
- **Shared Maps URL parsing (`android-app/src/shims/actions/places.ts`)**:
  - Uses `extractFirstUrl` when shared text precedes the URL, supports reversed `<meta content="..." property="og:*">` attributes, and falls back to `headers.location` on `302` redirects.
- **UI parity**: inherits the shared *My filters* sheet, closed-places pill, redesigned mobile filter bar, bottom-sheet language selector, and circular theme transition.

## [0.9.9] - 2026-12-30

### 🌐 Web / Server (Docker)
- **AI enrichment with web search & city when adding places (`NewPlaceForm.tsx`)**: when pasting or sharing a Google Maps link (especially links with empty OpenGraph metadata), `NewPlaceForm` now passes `city`, `groupId` (from the selected target space), and `useWebSearch` to `enrichPlaceDraftWithAiAction`, and awaits `getAiStatusAction()` to avoid mount race conditions.
- **Richer descriptions & no hallucinated tags (`src/lib/actions/ai.ts`)**:
  - Upgraded `summaryNote` prompt (2–3 concrete sentences on cuisine, vibe, specialties, and format/price) forbidding generic filler like *"Restaurant located in <City>."* or repeating only the venue name.
  - Adjusted `tags` range to `0–6` with an anti-hallucination rule so generic tags (`homemade`, `traditional`, etc.) are never invented without evidence.
  - Raised `maxTokens` (`900` with web search / `480` without) and expanded `summaryNote` cap from `320` to `480` characters.
- **Fixed SearXNG search query (`src/lib/actions/ai.ts`)**: strips the country suffix after the comma (`Zaragoza, Spain` → `Zaragoza`) and drops `cerrado`/`direccion` (`closed`/`address`) so results focus on the actual restaurant instead of unrelated closed venues.

### 📱 Android App
- **AI enrichment parity (`android-app/src/shims/actions/ai.ts`)**: synced the same `summaryNote` prompt/filters, anti-hallucination `tags` rule (`0–6`), expanded `maxTokens`, and cleaner SearXNG query.

## [0.9.8] - 2026-12-30

### 🌐 Web / Server (Docker)
- **Fixed mobile scroll lock app-wide (`BottomSheet.tsx` + 24 modals)**: fixed the bug where closed modals calling `useSwipeToClose(onClose)` without `{ disabled: !isOpen }` (such as `BulkCopyPlacesModal` on `/admin?tab=places`) locked `html`/`body` with `overflow: hidden`. Also fixed horizontal overflow in `SearchableSelect.tsx`, `AdminDashboard.tsx`, and `PlacesTableManager.tsx`.
- **Unified mobile bottom-sheet user menu (`AdminUserMenu.tsx`, `UserHeader.tsx`)**: Superadmin and Group Admin avatar menu now slides up via `DraggableSheet` and shares the same main shortcuts via `/?open=lists|groups|stats|profile`, **Explore**, **Documentation**, **Donate with PayPal**, **Clear cache**, and **Log out**.
- **Quick Home button in Superadmin & Group Admin headers (`AdminDashboard.tsx`, `GroupAdminDashboard.tsx`)**: one-tap `home` shortcut back to the Explorer (`/`), plus `Escape` key closing on the Superadmin mobile drawer.
- **Quick “Incomplete” filter in *Places* table (`PlacesTableManager.tsx`)**: isolates places missing price (`???`), description, or tags to pair directly with bulk AI audits.
- **Security & backend hardening (`places.ts`, `ai.ts`, `client.ts`, `config.ts`, `web-search.ts`, `auth.ts`)**:
  - `parseUrlAction`, `searchAddressAction`, and `reverseGeocodeAction` now require authentication (`getCurrentUser()`) and group/coordinate validation.
  - `createPlaceAction` and `updatePlaceAction` enforce `http:`/`https:` on `googleMapsUrl`, coordinate bounds, and max field lengths; `updatePlaceAction` runs inside `db.transaction()` filtering `isNull(deletedAt)`.
  - `enrichPlaceDraftWithAiAction` strictly scopes `tags` queries to the active workspace `scopeKey` (preventing cross-tenant leaks) and clamps prompt inputs.
  - `isValidAiBaseUrl` expands SSRF blocking (link-local/CGNAT/IPv6 IMDS), AI/SearXNG `fetch()` calls disable redirects (`redirect: "error"`), and `searchWithSearxng` caps response size at 512 KB.
  - Removed the N+1 permission loop in `bulkDeletePlacesAction` (capped at 200 places) and revoked all sessions when an account is `disabled`.
- **Performance & accessibility (`BulkAiAuditModal.tsx`, `PlacesTableManager.tsx`, `UserHeader.tsx`, `StatsModal.tsx`, `ListsModal.tsx`)**: `BulkAiAuditModal` adds `useSwipeToClose`, scroll lock, `Escape`/backdrop close, and `aria-label`; memoized repeated inline filters and unified `download-file.ts` imports.

### 📱 Android App
- **Full *Local Manage* parity (`LocalAdminView.tsx`, `shims/actions/taxonomy.ts`)**:
  - Added **“Incomplete”** quick filter, bulk **`AI Audit ({n})`** (`BulkAiAuditModal`), tag search matching synonyms, and split AI detection (**`Detect duplicates`** / **`Detect synonyms`**) with per-tag checkboxes.
  - `renameTagAction`, `deleteTagAction`, `deleteOccasionAction`, `deleteEmpty*`, and `mergeTagsBatchAction` now update local SQLite places properly instead of no-op stubs.
  - Larger touch targets (`28×28px`, `16px` icons) on tag/occasion pills and row action buttons in *Places*.
  - **Native GastroMap splash screen (`patch-android.mjs`)**: removed Capacitor's default `splash.png` assets and replaced them with `drawable/splash.xml` and `values-v31/styles.xml` using the GastroMap icon.

## [0.9.7] - 2026-12-30

### 🌐 Web / Server (Docker)
- **Fixed alert translation keys in `/admin` (`AdminDashboard.tsx`)**: weak-secret and default `admin / admin` password alerts now reference `admin_demo.*` properly.
- **Shared user menu across Superadmin & Group Admin (`AdminUserMenu.tsx`, `AdminDashboard.tsx`, `GroupAdminDashboard.tsx`)**: Group Admin header now includes the same user dropdown with avatar, role badge, Explorer/Admin/Docs links, and logout.
- **Upgraded Admin Taxonomy & AI tag tools (`TaxonomyManager.tsx`, `src/lib/actions/ai.ts`)**:
  - Admin tag search now matches **tag synonyms** too.
  - Removed the misplaced duplicate-tags panel from the **Occasions / Plans** tab.
  - Split into **two distinct actions**: **`Detect duplicates`** (typos, singular/plural, accents) and **`Detect synonyms`** (semantic equivalents/translations saved as synonyms on the target tag).
  - Added **per-tag checkboxes** inside each suggested group so you pick exactly which tags to unify.
- **AI place audit (`ai.ts`, `parsers.ts`, `EditPlaceModal.tsx`)**:
  - `enrichPlaceDraftWithAiAction` now automatically loads **all tag synonyms** (reusing canonical tag IDs instead of duplicating) and enforces strict **tag vs. standout dish** separation (specific dishes go to `dishes`, never `tags`).
  - Clicking **`Complete / Audit with AI`** in Edit Place now opens an **interactive checkbox preview** (tags to add/remove, standout dishes, occasions, estimated price range, and summary note) before applying any change.
  - **Optional web search when auditing places (`src/lib/ai/client.ts`, `src/lib/ai/web-search.ts`, `AiSettingsCard.tsx`, `docker-compose.yml`)**: Superadmin selector with 3 modes (**Off**, **Gemini native** using `google_search` grounding with no extra Docker, or **optional SearXNG** via Docker profile `profiles: ["websearch"]` with a **Test** button). Runs only when clicking *Complete / Audit with AI* to check permanent closures (`possibleClosed`), real pricing, menu, and **verified location** (`address`, `city`, `latitude`, `longitude`, pre-checked only when missing), displaying clickable **sources checked**.
  - **Bulk AI audit from *Places* table (`BulkAiAuditModal.tsx`, `PlacesTableManager.tsx`)**: when selecting multiple places with AI enabled, an **`AI Audit ({n})`** button runs sequential checks (up to 25), previews every suggestion with checkboxes, and applies them in one click.
  - **False `/setup` guard (`src/lib/auth.ts`)**: `countUsers()` now returns `0` only on missing table (`42P01`) and rethrows DB connection/credential errors (e.g. wrong `POSTGRES_PASSWORD`).
  - **Release highlight banner (`src/lib/whats-new.ts`)** updated to `0.9.7` and optional `COMPOSE_PROFILES=websearch` / `SEARXNG_SECRET` added to `.env.example`.

### 📱 Android App
- **Full parity for `suggestTagMergesWithAiAction(tagNames, mode)`, AI place audit, and web search selector (Gemini native / optional external SearXNG)** in `android-app/src/shims/actions/ai.ts`.

## [0.9.6] - 2026-12-30

### 🌐 Web / Server (Docker)
- **Tag search inside Filters (`DecisionAssistantModal.tsx`)**: now matches configured **tag synonyms** as well (e.g. typing `biscuit` shows `#cookie`), and **selected tags and standout dishes** always float to the front without getting hidden by the initial cap.

### 📱 Android App
- **Full parity** with synonym search and selected-first sorting inside the Filters modal.

## [0.9.5] - 2026-12-30

### 🌐 Web / Server (Docker)
- **Tag synonyms (`schema.ts`, `0026_tag_synonyms.sql`, `taxonomy.ts`, `explorer-filters.ts`, `TaxonomyManager.tsx`)**: configure synonyms on any tag (e.g. `#cookie` → `biscuit, biscuits` or `#cheesecake` → `tarta de queso`) from the **Synonyms (`translate`)** button under Admin / Group Taxonomy. Searching any synonym immediately matches places carrying that tag. Includes a **`✦ Suggest with AI`** button (when AI is enabled) to auto-fill synonyms, translations, and common typos.
- **Richer demo data (`demo-seed-data.ts`, `demo-auto-reset.ts`, `localStore.ts`)**: added **default tag synonyms** (`cookie ↔ galleta`, `cheesecake ↔ tarta de queso`, `tapas ↔ tapeo`, etc.), flagship places with **4–6 comments** to showcase the *Minimum comments* filter, and in Android Local Mode a 6th spot (*La Galleta de Oro*), an **extra branch** on *Brasa del Norte*, and 2 **Quick notes (“To complete”)** (including an aging `7+ days` note).

### 📱 Android App
- **Full tag synonym parity (`localStore.ts`, `android-app/src/shims/actions/taxonomy.ts`, `LocalAdminView.tsx`)**: persisted directly in local SQLite and indexed live in the explorer search.

## [0.9.4] - 2026-12-29

### 🌐 Web / Server (Docker)
- **Scrollable Superadmin Places table (`PlacesTableManager.tsx`, `AdminDashboard.tsx`)**: added `min-w-0 max-w-full`, horizontal (`overflow-x-auto`) and vertical (`max-h-[70vh] overflow-y-auto`) scrolling with a `sticky` header and `min-w-[880px]` so columns never clip or lock up.
- **Larger mobile “Share” and “Directions” menus (`PlaceCard.tsx`)**: roomier touch targets on mobile bottom-sheets (`py-3`, `text-sm`, `22px` icons) while keeping compact popovers on desktop.
- **Full-width mobile search, integrated Quick actions & fixed Map/List toggle (`MobileFilterBar.tsx`, `PlacesExplorer.tsx`, `UserHeader.tsx`, `CommandPalette.tsx`)**: the search bar spans 100% width for easier **AI** prompts, the duplicate header icon is removed in favor of an integrated **Quick actions (`bolt`)** icon inside the search pill (opening a clean mobile sheet with no redundant search), and the **Map / List** toggle stays pinned in the same rightmost spot alongside view layout, sorting, and pagination controls.
- **Add branches straight from Edit Place (`EditPlaceModal.tsx`)**: *Add location* now features **direct address/venue autocomplete** (`Photon + Nominatim`) and **auto-analyze on paste** for Google/Apple Maps links or raw coordinates.
- **`⋯` menu shortcut “Add branch” & larger mobile menus (`PlaceCard.tsx`, `UserHeader.tsx`)**: added **“Add branch”** under *Manage* (opens *Edit* straight to the branches section), removed the duplicate *Add to compare* mobile row, and enlarged `⋯` and user menu touch targets (`py-3`, `text-sm`, `22px` icons).
- **3 new AI integrations (hidden when AI is disabled)**:
  - **AI itinerary generator in Lists (`ListsModal.tsx`)**: **`Organize with AI`** button (toggleable `2d` / `3d`) grouping stops by neighborhood/proximity with day labels and short meal tips.
  - **Semantic duplicate tag detection (`TaxonomyManager.tsx`, `LocalAdminView.tsx`)**: **`Detect similar with AI`** button proposing synonym merges (*#japo*, *#japones* → *#sushi*) with one-tap apply.
  - **WhatsApp-ready AI comparison (`ComparePlacesModal.tsx`)**: **`Compare with AI`** button showing a clear winner, pros/cons, estimated budget per person, and **`Copy for WhatsApp`**.

### 📱 Android App
- **More reliable Share-from-Maps capture (`patch-android.mjs`, `App.tsx`)**: `ACTION_SEND` and deep-link intents are now buffered natively (`pendingShareText` / `consumePendingShare`) and flushed on `onPageFinished` so cold starts never drop the Add Place modal.
- **Auto-open downloads (`patch-android.mjs`)**: after saving previewable files (PDF, images, `.ics` calendars) to Downloads, Android launches `Intent.ACTION_VIEW` to open them immediately.
- **Full parity** with the 100%-width mobile search bar, enlarged *Share / Directions* sheets, and upgraded *Add location* flow.

## [0.9.3] - 2026-12-29

### 🌐 Web / Server (Docker)
- **Standout dishes filter (`DecisionAssistantModal.tsx`, `PlacesExplorer.tsx`)**: the individual standout dish pills and search input now only appear when the **“With standout dishes”** toggle is active; turning it off also clears any selected dish so no hidden filter stays applied.

### 🌍 Landing & Documentation
- **Updated landing page (`landing/index.html`, `landing/script.js`)**: reflects `v0.8.8`–`v0.9.3` highlights (merged **Photon + Nominatim** autocomplete with no Google API key, **optional multi-provider AI** with cost tracking and natural-language search, **“Where to go?” / “Organize” / “To complete”** menus, **minimum comments** filter, mobile drag-to-close bottom-sheets, and Android Local Mode Admin with *Health*, *Trash*, and *APIs & AI*).
- **Up-to-date docs & READMEs (`README_ES.md`, `README.md`, `DOCUMENTACION.md`, `DOCUMENTATION.md`)**: brought in line with `v0.9.x` (removed stale `dev` labels and documented AI, OSM search, *Where to go?*, *Minimum comments*, and upgraded Local Mode).

### 📱 Android App
- **Full parity** on the **Standout dishes** filter (dish picker only renders when *With standout dishes* is enabled).
- **Local-Mode-aware tip banner (`ExplorerBanners.tsx`)**: no longer mentions *Polls* when unavailable, and updates the wording to reference the **“Where to go?”** menu in both modes.
- **Updated Android README (`android-app/README.md`)**: documents *Health*, *Trash*, *Import / Restore JSON*, *APIs & AI* (Google Places New BYOK + AI in SQLite), drag-to-close bottom-sheets, and `setAllowedServerHost`.

## [0.9.2] - 2026-12-29

### 🌐 Web / Server (Docker)
- **Improved filters (`MultiSearchableSelect.tsx`, `DecisionAssistantModal.tsx`, `PlacesExplorer.tsx`, `explorer-filters.ts`)**:
  - **Selected** tags/options now float to the top when reopening any filter dropdown.
  - Fixed missing `common.clear` literal label in standout dishes filter and `LocationPicker`.
  - The **Standout dishes** filter section now only renders when places with standout dishes exist.
  - New **Minimum comments** filter (`Any`, `1+`, `2+`, `4+`, `6+`) with active chip in the explorer.
  - **“For now”** button now toggles off when clicked a second time.
- **Natural-language AI search (`src/lib/ai/parsers.ts`, `src/lib/actions/ai.ts`, `PlacesExplorer.tsx`)**:
  - Detects **`nearMe`** (*“near me”*, *“nearby”*) to enable/use GPS and sort by distance.
  - Detects **`neighborhood`** (districts/areas like *“centro”*, *“downtown”*, *“chueca”*) to narrow down results within the city.
- **Redesigned “How it works” guide (`QuickGuideModal.tsx`)**: organized into 3 tabs (**Basics**, **Adding places**, and **AI (optional)**) explaining everything available when AI is enabled.
- **Scroll lock & mobile context menus (`BottomSheet.tsx`, `PlaceCard.tsx`, `ListsModal.tsx`)**:
  - Ref-counted background scroll lock while modals/bottom-sheets are open so the underlying page never scrolls.
  - Smooth drag-to-close animation on the top gray handle (`SheetHandle`) with both `touch` and `pointer` support.
  - **New `DraggableSheet` across every mobile menu & modal** (`UserHeader`, `MobileFilterBar`, `QuickNotesModal`, `AiNaturalFilterModal`, `CommandPalette`, `InviteQrModal`, `PlaceCard` —*⋯*, *Share*, *Navigate*, *Branches*— and `ListsModal` —`⋯` portaled at `z-[1350]`—): all open as bottom-sheets with smooth shutter drag-to-close (`animation: none` while dragging) and no accidental close on `scroll`, keeping compact popovers on desktop.

### 📱 Android App
- **Full parity** with all `v0.9.2` upgrades (filters, minimum comments, AI guide section, scroll lock, drag-to-close, mobile bottom-sheet context menus, plus `nearMe` / `neighborhood` in `android-app/src/shims/actions/ai.ts`).

## [0.9.1] - 2026-12-29

### 📱 Android App
- **Critical fix when connecting to your self-hosted server (`android-app/scripts/patch-android.mjs`, `android-app/src/App.tsx`)**: added `setAllowedServerHost` to the native `GastroMapFiles` bridge (persisted in `SharedPreferences`) so your own GastroMap instance loads inside the app's `WebView` instead of opening Chrome.
- **Hid “Personal Map ⌄” workspace switcher in Local Mode (`UserHeader.tsx`)**: there are no groups offline, so the redundant header dropdown is now hidden.
- **Upgraded Local Admin (`android-app/src/local/LocalAdminView.tsx`)**:
  - **Data Health & Trash** (new `Health` tab): detects places missing coordinates, categories, tags, Maps URLs, and potential duplicates (`< 50 m` or matching name), and lets you restore or empty deleted places (deleting from *Places* now moves items to Trash first).
  - **Import / Restore JSON** inside *Data & backup* (supports local backups without duplicating existing places).
  - **View / Edit button** on each item in the *Places* tab.
  - **Optional Google Places API (New) in Local Mode (`localGooglePlaces.ts`, `android-app/src/shims/actions/places.ts`)**: new card inside **`APIs & AI`** to store your own key in native SQLite, test it, configure a **monthly limit** (`900` default), view **requests used / saved by cache**, read the step-by-step setup guide, and enrich Maps links with official name, exact coordinates, and price range.
  - **Redesigned “Categories & Tags”**: visual `CustomSelect` icon picker rendering actual Material Symbols icons (fixing the `restaur…` overflow) and **Source / Target** stacked on separate full-width lines when merging.

## [0.9.0] - 2026-12-29

### 🌐 Web / Server (Docker)
- **Removed automatic Overpass API lookup (`src/lib/overpass.ts`)**: stopped fetching and appending OpenStreetMap opening hours, outdoor seating, phone, and website into notes (`NewPlaceForm.tsx`, `EditPlaceModal.tsx`), keeping only the merged **Photon + Nominatim** venue search.

### 📱 Android App
- **Parity with web**: Overpass API lookup also removed from the local Android bundle (`android-app/`).

## [0.8.9] - 2026-12-29

### 🌐 Web / Server (Docker)
- **Optional multi-provider AI integration (`src/lib/ai/*`, `src/lib/actions/ai.ts`, `AiSettingsCard.tsx`)**:
  - Supports **Google Gemini**, **Claude (Anthropic)**, **OpenAI**, **Groq**, **OpenRouter** (sorting `:free` models first), and **Ollama** (self-hosted / OpenAI-compatible). Disabled by default and configurable via `.env` or Admin settings.
  - New collapsible **Artificial Intelligence** card below *Settings & Maps* in `SettingsManager.tsx`: styled `CustomSelect` provider picker, free-tier guide and recommended models per provider, automatic live model loading, connection test with latency, and AES-256-GCM encrypted keys stored in `app_settings`.
  - **Usage & estimated cost tracker (`src/lib/ai/usage.ts`)**: tracks real input/output tokens returned by each provider, splits **This month** and **All-time total**, estimates USD cost (`$0.00` for Ollama and `:free` models), and provides a reset button.
- **Inline `✦ AI` toggle in the main search bar (`PlacesExplorer.tsx`, `MobileFilterBar.tsx`)**:
  - Switches the search box into natural-language mode (indigo state), pauses live literal filtering while typing, and applies structured filters on **Enter** or `→` (mapping `priceLevels` `1–4` to `€`–`€€€€` and clearing `query` when no specific place/dish is named).
- **AI-enhanced link/text autocomplete (`NewPlaceForm.tsx`, `TagInput.tsx`)**:
  - Preserves the full pasted message from WhatsApp/Instagram/TikTok while `parseUrlAction` resolves exact coordinates, address, and `googlePlaceId`.
  - New `enrichPlaceDraftWithAiAction` and manual **`✦ Complete with AI`** button to suggest `#tags` (preferring existing ones), occasions, recommended dishes, price estimates, and a concise summary note when Google Places API is unavailable or over quota.
- **Additional modal integrations (`QuickNotesModal.tsx`, `AiNaturalFilterModal.tsx`, `PlaceCommentsThread.tsx`, `ExportImportModal.tsx`)**:
  - **`With AI`** in quick notes, **`Search with AI`** inside *Where to go?*, **`Summarize with AI`** on comments (≥ 2 reviews), and **`Extract with AI`** for freeform lists in import.
  - Every AI button/toggle stays hidden when AI is disabled.
- **Upgraded place search with no Google Maps API or AI required (`src/lib/photon.ts`, `src/lib/osm-suggestions.ts`, `src/lib/geocoding.ts`, `LocationPicker.tsx`, `NewPlaceForm.tsx`, `EditPlaceModal.tsx`)**:
  - **Merged & deduplicated Photon + Nominatim**: when Photon returns fewer than 3 hospitality POIs, Nominatim is also queried and both lists are merged without duplicates (`< 30 m` or same name `< 60 m`), ranking hospitality venues and your **exact city** first. Includes a quick `×` clear button and source badges (`Photon` / `OSM`).
  - **Autocomplete right inside “Place name”**: picking a venue fills **name** (top), **street address** (below), city, coordinates, an **automatic Google Maps URL** (when empty), plus free **`#tags`** and **occasions** inferred from OSM `amenity`/`cuisine`.
  - **`✦ Complete with AI` button in `EditPlaceModal`** (when AI is enabled) to suggest tags, occasions, price, and summary for already saved places.
  - **`SearchableSelect` dropdowns** for **Province** and **Municipality** (replacing native `<select>`, aligned on a single row alongside **Country** on desktop) plus **geo bias from the first keystroke** (`gastromap_last_geo_bias_v1`, also updated when using GPS).

### 📱 Android App
- **Full local AI parity with no server required (`android-app/src/shims/actions/ai.ts`, `android-app/src/local/LocalAdminView.tsx`)**:
  - Directly reuses `src/lib/ai/*` (config, HTTP client, parsers, and cost estimation), storing the user's API key and usage counters strictly inside the device's native SQLite database (`gastromap_local.db`, `local_kv` table).
  - New **`✦ AI`** tab inside **Admin (Local Mode)** reusing `AiSettingsCard.tsx`, with automatic model loading, connection testing, and estimated cost tracking.
  - All AI features (inline `✦ AI` search toggle, `✦ Complete with AI`, quick notes, review summaries, and freeform list import) work locally with the user's own API key.
- **Photon place search + “Place name” autocomplete (`android-app/src/shims/actions/places.ts`)**: full parity with web (Photon with Nominatim fallback, geo bias, automatic Maps link, and OSM tags/occasions).

## [0.8.8] - 2026-12-29

### 🌐 Web / Server (Docker)
- **New unified “Where to go?” and “Organize” menus (`WhereToGoMenu.tsx`, `ExplorerMoreMenu.tsx`, `MobileFilterBar.tsx`, `PlacesExplorer.tsx`)**:
  - **`Where to go?`** groups decision tools by intent (**I'll decide** → Assistant, **Surprise me** → Wheel/Tournament/Full plan, **Let the group decide** → Polls with live counter, and **For you** → taste-based sorting).
  - **`Organize`** (replaces `⋯`) groups **To complete** (amber counter) and **Import / Export** with zero duplication.
  - On **mobile**, row 2 stays clean with no clipped scrolling (`Filters`, `Near me`, `Where to go?`, `Organize`), opening touch bottom-sheets (*To list* and *Save filter* moved inside *Organize*).
- **Bottom-sheet modals & group switcher on mobile (`UserHeader.tsx`, `CommandPalette.tsx`, `InviteQrModal.tsx`)**:
  - Workspace/group switcher now opens as a mobile bottom-sheet and lifts `<header>` to `z-[1050]` so it never sits behind the map's `Scroll list` button.
  - `CommandPalette` and `InviteQrModal` converted to mobile bottom-sheets (`items-end`, drag handle, and `safe-area-inset-bottom`), unifying 100% of modals.
- **Upgrades to “Quick note / To complete” (`QuickNotesModal.tsx`)**:
  - **Paste multiple notes at once**: multiline mode to capture several recommendations in one go (1 per line, stripping bullets/numbers).
  - **In-modal search**: live accent-insensitive filter once you have more than 2 notes.
  - **Aging badge & filter (`7+ days`)**: highlights notes older than 7 days and adds a quick `Older (N)` filter button.
- **What's new banner (`src/lib/whats-new.ts`)**: updated to `0.8.8`.

### 📱 Android App
- **Full parity for “Where to go?” and “To complete”**: both upgrades share the exact same UI and local SQLite shims in `android-app/`.
- **Version bump (`versionCode 808` / `0.8.8`)**: automatically synced via `npm run bump -- 0.8.8`.

## [0.8.7] - 2026-12-29

### 🌐 Web / Server (Docker)
- **Built-in documentation center expanded to 8 tabs (`src/components/docs/DocsViewer.tsx`, `src/app/docs/page.tsx`, `src/app/api/docs/[type]/route.ts`, `Dockerfile`)**: copied `PRIVACY*.md`, `SECURITY*.md`, `CONTRIBUTING*.md`, and `SELF_HOSTING*.md` into the Docker image, docs API, and in-app viewer with a symmetric grid (4×2 desktop / 2×4 mobile) and localized `i18n` labels (`es.json`, `en.json`, `translations.csv`).
- **Documentation & READMEs rewritten for `v0.8.7` (`DOCUMENTACION.md`, `DOCUMENTATION.md`, `README_ES.md`, `README.md`, `android-app/README.md`)**: updated to reflect *Quick note / To complete*, invite-only default signup, hardened `docker-compose.yml`, weak-secret alerts, external browser links on Android, and unified versioning.

### 🌍 Landing & Documentation
- **Expanded & redesigned documentation hub (`landing/docs.html`, `landing/docs.js`, `landing/index.html`, `landing/script.js`, `landing/styles.css`)**:
  - Added 4 new tabs: **Self-Hosting**, **Privacy**, **Security**, and **Contributing**.
  - Localized Spanish tab labels (**README → Resumen**, **Changelog → Cambios**, **Sponsors → Apoyar**) across `docs.html`, `docs.js`, `index.html`, and `script.js` while keeping English labels intact.
  - Redesigned the tab bar as a symmetric segmented control grid (4×2 on desktop, 2×4 on mobile) with uniform heights and an orange gradient active state.
  - Replaced the 3 large cards in the landing `#docs` section with a compact 8-card grid (4×2 desktop / 2×4 mobile).
- **Compact, shared footer across the landing (`landing/index.html`, `landing/styles.css`, `landing/docs.html`, `landing/privacy.html`, `landing/terms.html`, `landing/view.html`, `landing/sponsors.html`)**: trimmed from 14 to 7 essential links (`Live demo`, `List viewer`, `Docs`, `Privacy`, `Terms`, `GitHub`, `Donate ♥`) and unified across every subpage.
- **Unified header across all subpages & vertical button centering (`.btn`, `.btn-sm`)**: shared `<header>` with the `GastroMap` logo, **Back to landing** button (full text on desktop / compact circular `←` on mobile with no overlap), language toggle (`EN`/`ES`, synced with in-page switches on `privacy.html` and `terms.html`), light/dark theme toggle, and `desktop-only` CTAs (`Live demo ↗`, `♥ Donate`, `GitHub`).
- **Automatic version sync on subpages (`scripts/bump-version.mjs`)**: extended to update the footer badge (`vX.Y.Z · Web GPL-3.0`) across all 5 `landing/` subpages.

### 📱 Android App
- **Offline documentation viewer expanded to 8 tabs (`android-app/src/local/LocalDocsRoute.tsx`)**: bundled `SELF_HOSTING*.md`, `PRIVACY*.md`, `SECURITY*.md`, and `CONTRIBUTING*.md` offline (`?raw`) in parity with web and landing.
- **Version bump (`versionCode 807` / `0.8.7`)**: automatically synced via `npm run bump -- 0.8.7`.

## [0.8.6] - 2026-12-29

### 🌐 Web / Server (Docker)
- **New “Quick note” / “To complete” inbox (`quick_place_notes`, `QuickNotesModal.tsx`, `NewPlaceForm.tsx`, `PlacesExplorer.tsx`)**:
  - *Quick note* toggle inside **Add** to capture recommendations in 2 seconds (*“Harbor Tavern (recommended by Anna, try the octopus)”*) with no address, map, or categories required—keeping the map, filters, and stats clean.
  - Discreet **`To complete (N)`** pill in the explorer (when pending notes exist) plus a permanent entry inside the `⋯` menu with actions to **Complete place** (smartly splits place name and full note and removes the note on save), **Search Maps**, relative date (*Today*, *Yesterday*, *N days ago*), **Edit**, or **Discard**.
  - Added SQL migration `0025_quick_place_notes.sql` and user/group-isolated `quick_place_notes` table.
- **What's new banner (`src/lib/whats-new.ts`)**: updated to `0.8.6`.
- **Modularization of large files (`places.ts`, `PlacesExplorer.tsx`, `PlaceCard.tsx`, `ListsModal.tsx`, `UsersManager.tsx`, `TaxonomyManager.tsx`)**: extracted `places/{trash,health-matches,locations,copy,duplicates,queries}.ts`, `explorer/{ExplorerBanners,ExplorerMobileMapCard,ExplorerPagination,ExplorerCompareBar,ExplorerMoreMenu,ExplorerRadiusBar,ExplorerSavedFiltersBar,ExplorerForYouBanner,ExplorerCustomPointBar,ExplorerModals}.tsx`, `place-card/{PlaceCardModals,PlaceCardDetails}.tsx`, `lists/{ListBulkPlacesTable,ListFilterEditorPanel}.tsx`, `admin/users/UsersActionModals.tsx`, and `admin/taxonomy/TaxonomyActionModals.tsx` (**22 focused modules**, **~3,550 lines extracted**; `places.ts` down from `3,561` to `1,530` lines, **−57%**, and `PlacesExplorer.tsx` down from `3,764` to `3,196`).
- **Docker Compose & secret hardening (`docker-compose.yml`, `docker-compose.dev.yml`, `.env.example`)**:
  - `docker-compose.yml` now uses the published image (`alebupal/gastromap:latest`), adds an `app` `healthcheck` (`/api/health`), and **requires** `POSTGRES_PASSWORD` and `SESSION_SECRET` (`${VAR:?error}`) with no fallback secrets.
  - Added dedicated `docker-compose.dev.yml` for local development (wired into `npm run dev`).
  - Updated `.env.example` with `example.com` domains and `openssl rand` commands.
- **Invite-only by default & `/admin` placeholder warning (`settings.ts`, `admin/page.tsx`, `AdminDashboard.tsx`)**:
  - Public registration now defaults to **disabled (invite-only)** until an admin explicitly enables it.
  - Added a critical alert banner in `/admin` when production detects placeholder or weak `SESSION_SECRET` or `POSTGRES_PASSWORD` / `DATABASE_URL` values (without leaking values to the client).
- **Privacy, licensing, contributing & self-hosting docs**:
  - Added [PRIVACY.md](PRIVACY.md) (full outbound connections table), [CONTRIBUTING.md](CONTRIBUTING.md) (with per-folder license table: `GPL-3.0-or-later` web/server vs `All rights reserved` Android), and [SELF_HOSTING.md](SELF_HOSTING.md) (Caddy, Traefik, Nginx Proxy Manager, `pg_dump` backup/restore, and rate limiting note).
  - Fixed outdated `v0.2.x` reference in [SECURITY.md](SECURITY.md).
- **PR CI, community templates & automatic version sync**:
  - Added `.github/workflows/ci.yml` (`npm run preflight` on PRs), `.github/ISSUE_TEMPLATE/` (`bug_report.yml`, `feature_request.yml`), and `.github/dependabot.yml`.
  - Extended `scripts/bump-version.mjs` to sync `landing/index.html` and `landing/script.js` as well.

### 🌍 Landing
- **User-focused hero copy & CTAs (`landing/index.html`, `landing/script.js`)**: clearer positioning around saving, sharing without signup, and deciding as a group; segmented CTAs (*Use it on my phone* / *Set it up for my group* / *Try demo without signing up ↗*) and version badge synced to `v0.8.6`.

### 📱 Android App
- **“Quick note” / “To complete” parity**: local SQLite persistence (`gastromap_local_v2_quick_notes`), `android-app/src/shims/actions/quick-notes.ts`, and direct *Quick note* opening when sharing plain text (without a URL) from WhatsApp or Notes into GastroMap.
- **Open external links in the browser (`android-app/scripts/patch-android.mjs`)**: tapping external `http://` / `https://` links such as GitHub, the official website (`gastromap.duckdns.org`), PayPal, Google Play, WhatsApp, or Instagram now opens them in Chrome / the default external browser instead of inside the app's `WebView`. Internal navigation (`localhost` in Local Mode and the connected server host in Server Mode) remains inside the app.
- **Version bump (`versionCode 806` / `0.8.6`)**: automatically synced via `npm run bump -- 0.8.6`.

## [0.8.5] - 2026-12-27

### 🌐 Web / Server (Docker)
- **More intuitive, cleaner lists (`ListsModal.tsx`)**:
  - **Auto-open on creation**: newly created manual lists expand automatically straight into *Add / remove places*.
  - **3 clear buttons per collapsed card**: **`+ Add places`** / **`View / edit places ⌄`** (with chevron), **`Share ▾`** (*Copy link*, *Open guide*, *WhatsApp*, *Story PNG* with 3 themes, and *#list*), and **`⋯`** (*Filter on map*, *PDF*, *Calendar `.ics`*, *`.gastromap`*, *Offline*, *Duplicate*, *Edit name*, and *Delete*).
  - **Helpful empty state** inside empty lists and **`Route Day X`** label on multi-stop day chips.
- **Redesigned public guide (`PublicGuideView.tsx`)**: full-width title, cleaner action bar (`Up`, *Route in Google Maps*, *Save to my GastroMap*, `Share ▾`, and `⋯`), *Trip checklist* shown only once at least one place is checked, `Itinerary / List` toggle and day chips on one row, and singular/plural fix (`1 place`).
- **`Comments` button always visible in `PlaceCard.tsx`**: add a comment in one tap even when none exist yet (count badge shows only when > 0).
- **Compact mobile header (`PlacesExplorer.tsx`, `globals.css`)**: removed *Featured Places* title and redundant progress bar, reduced to 2 clean rows (`N places` + view toggles; `Recent ▾` + `50 / page ▾` using `appearance-none` and `gm-compact-select` at `11px`).
- **Website footer when sharing (`PlaceCard.tsx`, `ListsModal.tsx`)**: added `cards.shared_via_gastromap` with `SITE_URL` across Copy details, native Share, WhatsApp, and Instagram.
- **What's new banner (`src/lib/whats-new.ts`)**: updated to `0.8.5`.

### 📱 Android App
- **UI parity & versioning (`versionCode 805` / `0.8.5`)**: includes all `ListsModal.tsx`, `PlaceCard.tsx`, compact mobile header, and `SITE_URL` share footer improvements, automatically synced via `npm run bump -- 0.8.5`.

## [0.8.4] - 2026-12-26

### 📱 Android App
- **Fixed double keyboard shrinking in search inputs (`android-app/scripts/patch-android.mjs`)**: prevented the `WebView` from collapsing twice on Android 15/16 (which caused a large blank gap and pushed the bottom bar to the top when typing in search boxes or Admin user search). `contentView` now applies padding strictly for `systemBars() | displayCutout()` (`bottom = 0` while the IME is visible) and forwards `windowInsets` with those insets cleared so `adjustResize` handles the keyboard once.
- **Removed duplicate top gap in `/admin` and `/group-admin` (`AdminDashboard.tsx`, `GroupAdminDashboard.tsx`)**: removed redundant `env(safe-area-inset-top)` padding on the header and mobile drawer so Android no longer adds double status-bar spacing.
- **Version bump (`versionCode 804` / `0.8.4`)**: automatically synced via `npm run bump -- 0.8.4`.

## [0.8.3] - 2026-12-25

### 🌐 Web / Server (Docker)
- **Version alignment (`0.8.3`)**: aligned web/server version with the Android app (`package.json`, `README_ES.md`, `README.md`).
- **Cleaner mobile & first-run experience (`PlacesExplorer.tsx`, `MobileBottomNav.tsx`, `UserHeader.tsx`, `DocsViewer.tsx`)**:
  - **Mobile bottom bar**: replaced *Stats* with **`Lists`** (`Explore · Add · Lists · Menu`); *Stats / Wrapped* remains available inside *Menu*.
  - **Calm empty state**: when there are no saved places yet, the empty map, *BottomSheet* handle, `0 places`, `Page 1 of 1`, `Recent`, and `10 / page` controls are hidden so onboarding stands cleanly on its own.
  - **Desktop & mobile user menu (`UserHeader.tsx`)**: fixed desktop positioning so it always opens directly below the avatar (`sm:left-auto` + dynamic `top`/`right`), and compacted the mobile menu by hiding redundant *Official website* (already in the footer).
  - **Mobile docs (`DocsViewer.tsx`)**: switched tabs to a **2×2 grid** on mobile so all 4 labels read in full, and removed the duplicate *Back* button when a global header is present.
  - **Mobile footer (`page.tsx`, `App.tsx`)**: tightened bottom padding above the bottom navigation bar.
- **Discreet “What's new” banner (`src/lib/whats-new.ts`)**: dismissible per-version highlight shown only when `LATEST_RELEASE_HIGHLIGHT.version === APP_VERSION`, linking straight to `/docs?tab=changelog`.
- **Redesigned Santa hat (`GastroMapLogo.tsx`, `UserHeader.tsx`)**: taller natural curve with `h-auto` so it no longer looks squashed, plus seasonal top header padding.

### 📱 Android App
- **Fixed blank screen when keyboard opens (`android-app/scripts/patch-android.mjs`)**: separated system insets (`systemBars() | displayCutout()`) and IME insets (`ime()`), applied `bottom = Math.max(sys.bottom, ime.bottom)` returning `windowInsets` unconsumed, and set a transparent `WebView` background.
- **Cleaner connecting screen & “no Docker” note (`android-app/src/App.tsx`)**: removed the temporary *Cambiar modo o servidor* button on `connecting` and added a note inside *Conectar a mi servidor* clarifying that Docker is not needed for Local Mode, with a link to the landing page (`SITE_URL`).
- **Local Mode onboarding & cleaner menu (`App.tsx`, `UserHeader.tsx`)**: unified empty state with *Add my first place* and *Import examples* (removing the old duplicate banner), renamed *Superadmin* to **`Local management`** in Local Mode, and removed the duplicate `pb-20` under the mobile footer.
- **Working offline docs (`DocsViewer.tsx`, `AdminDashboard.tsx`, `GroupAdminDashboard.tsx`)**: replaced the last direct `process.env.NEXT_PUBLIC_LANDING_URL` reads with `SITE_URL`, fixing `process is not defined` in Vite/Android.
- **Strict TypeScript in `android-app/` (`android-app/tsconfig.json`, `localStore.ts`, `shims/`)**: added a dedicated `tsconfig.json`, fixed all 48 real type errors (including `LocalListRecord` during deep-link import and `votedByMe`/`authorName` on local dishes), and wired `tsc -p android-app/tsconfig.json --noEmit` into `npm run preflight`.
- **Version bump (`versionCode 803` / `0.8.3`)**: version code automatically derived from `package.json` (`major*10000 + minor*100 + patch` via `scripts/bump-version.mjs`), ready for the Google Play closed testing track.

## [0.8.2] - 2026-12-25

### 🌐 Web / Server (Docker)
- **Security hardening (18 CodeQL alerts addressed)**:
  - Added `src/lib/safe-url.ts` (`safeExternalHref` / `safeHttpHref`) and applied it to dynamic links in `LinkifiedText.tsx`, `PlaceCard.tsx`, and `PlacesExplorer.tsx` to reject unsafe URL schemes (`javascript:`, `data:`).
  - `PlacesExplorer.tsx`: sanitized IDs persisted in `gastromap_post_visit_dismissed_v1` (validated against `/^[a-zA-Z0-9_-]{1,64}$/`) and stored only non-sensitive place fields in `gastromap_offline_collection_v1`.
  - `scripts/reset-admin-password.mjs`: switched to unbiased `crypto.randomInt()` and saved generated temporary passwords to an owner-only (`0600`) file instead of printing secrets to container logs.
  - `landing/script.js` & `tests/engineering-quality.test.mjs`: explicit allowlist for `data-doc-link` tabs and stricter URL assertions.

### 📱 Android App
- **Safer shims & SQLite storage (`android-app/src/shims/actions/places.ts`, `android-app/src/local/localSqlite.ts`)**: single-pass HTML entity decoding (`ENTITY_MAP`) to prevent double unescaping, removed the redundant `localStorage` mirror when native SQLite is active, and restricted browser fallback writes to an explicit `gastromap_local_v2_*` allowlist (never persisting profile or credentials).
- **Version bump (`versionCode 708` / `0.8.2`)**: fresh version code ready for Google Play.

## [0.8.1] - 2026-12-25

### 🌐 Web / Server (Docker)
- **User menu above all cards with BottomSheet animation (`UserHeader.tsx`)**: rendered through `createPortal(..., document.body)` at `z-[1200]` so it never slips underneath place cards or the map; on mobile it slides up from the bottom as a **BottomSheet** (matching *Wrapped*) with a blurred backdrop and drag handle.
- **Global site URL (`src/lib/site-config.ts`)**: added `SITE_URL` / `SITE_DISPLAY_URL` (defaults to `https://gastromap.duckdns.org/`, configurable via `NEXT_PUBLIC_LANDING_URL`) used across place, plan, and Story PNG cards (`share-card-image.ts`), **Wrapped** text and PNG exports (`StatsModal.tsx`), `UserHeader.tsx`, and the web footer (`page.tsx`).
- **Bilingual Sponsors docs (`SPONSORS_ES.md`, `SPONSORS.md`, `landing/docs.js`)**: fixed switching to the **Sponsors** tab on the landing docs viewer and split sponsors files into Spanish and English.

### 📱 Android App
- **Working cache clearing in WebView (`src/lib/cache.ts`, `UserHeader.tsx`, `SettingsManager.tsx`)**: replaced native `window.confirm()` (which could be ignored in Android WebView) with an inline two-tap confirmation, and also cleared `sessionStorage` and temporary `gastromap_cache_*` / `gastromap_offline_list_*` keys (preserving all user places, lists, profile, theme, and language).
- **UI parity**: includes the BottomSheet user menu above place cards and the global `SITE_URL` in every generated/shared card and summary.
- **Version bump (`versionCode 707` / `0.8.1`)**: fresh version code ready for Google Play.

## [0.8.0] - 2026-12-25

### 🌐 Web / Server (Docker)
- **Calmer, less overwhelming UI (`PlacesExplorer.tsx`, `PlaceCard.tsx`, `UserHeader.tsx`, `page.tsx`)**:
  - **Compact `⋯` actions menu**: *Random pick*, *Polls*, and *Import/Export* move under `⋯` to declutter the top toolbar (keeping *Search*, *Near me*, and *+ Add place*).
  - **Progressive disclosure filters**: advanced filter row stays collapsed behind **`+ Filters`** until toggled or active; removed stray bottom border on *My filters* and pagination controls when ≤ 5 places.
  - **Lighter `PlaceCard` cards**: show up to 2 `#tags` and collapse *signature dish, public notes, and private notes* behind **`Details` / `Less`** (plus *Comments* and *Compare* inside `⋯`).
  - **Cleaner counter bar & alignment**: hid `Page 1 of 1` on single-page views, removed the redundant progress bar from the list header, added a dismissible contextual tip for *Random pick* / *Polls* in `⋯`, tightened header → search spacing, and aligned the list column top and bottom edges with the map (`flex flex-col gap-3.5` + `calc(100vh-12rem+2px)`).
  - **Opaque sticky bar**: `lg:rounded-b-xl` with solid background so scrolled cards never peek through the top-left corner.
- **Automatic Christmas decorations (Dec 15 – Jan 7) (`GastroMapLogo.tsx`, `UserHeader.tsx`, `globals.css`)**:
  - Full-width Santa hat resting across the top of the logo icon, falling snow that piles up and is **shaken off every 16 s**, soft header snowflakes, and a **scalloped SVG fairy-light garland** with bulb sockets (`mb-4` spacing in Christmas season and `prefers-reduced-motion` support).
- **Sponsors & documentation (`SPONSORS.md`, `Dockerfile`, `/docs`, `README*.MD`)**:
  - Added bilingual `SPONSORS.md` featuring **`manueltomu`** as the first sponsor (without exposing email), discreet link in the web footer, **Sponsors** tab inside the Documentation Center (`/docs` & `/api/docs/sponsors`), and `/app/SPONSORS.md` in `Dockerfile`.
  - Upgraded `README_ES.md` / `README.md` with Android APK/AAB build instructions and updated contributing guidelines (`npm run preflight`, i18n, dual parity).

### 📱 Android App
- **Upgraded to Capacitor 8 (0 npm vulnerabilities)**: bumped `@capacitor/core`, `@capacitor/android`, `@capacitor/cli` to `^8`, `@capacitor/app` to `8.1.3`, `@capacitor/geolocation` to `8.2.7`, `@capacitor-community/sqlite` to `8.1.1`, `@capacitor-community/admob` to `8.5.1`, and `@revenuecat/purchases-capacitor` to `15.5.1`, resolving Dependabot `tar` alerts.
- **Native SQLite with auto-migration (`android-app/src/local/localSqlite.ts`)**: added SQLite persistence over `@capacitor-community/sqlite` with a synchronous in-memory cache and one-time automatic migration from `localStorage`, wired into `localStore.ts`, `localProfile.ts`, and `App.tsx`.
- **Deep link `gastromap://import` fixes (`App.tsx`, `patch-android.mjs`, `landing/view.js`)**: prevented premature server redirect when a deep link/share is pending, lowered native dispatch delay to `450 ms`, deferred the import summary alert until the UI renders, fixed `<GastroMapLogo>` props on splash/selector screens, and stripped any duplicate `list=` prefix.
- **UI parity & offline docs (`LocalDocsRoute.tsx`)**: includes offline **Sponsors** tab (`SPONSORS.md?raw`), all UX decluttering updates, and shared Christmas decorations (without external donation links inside the app UI).
- **Version bump (`versionCode 706` / `0.8.0`)**: fresh version code ready for Google Play.

### 🏠 Landing / Common
- **Public Sponsors page (`/sponsors`) (`landing/sponsors.html`, `landing/index.html`, `landing/docs.html`, `landing/docs.js`)**: dedicated page showcasing **`manueltomu`** as the first sponsor, clean `/sponsors` URL, footer link on the landing page, and 4th *Sponsors* tab in the docs viewer.

## [0.7.4] - 2026-12-25

### 🌐 Web / Server (Docker)
- **Seasonal Christmas header logo (`GastroMapLogo.tsx`, `UserHeader.tsx`)**: from Dec 15 to Jan 7, the header logo displays a Santa hat and golden sparkles (only inside the header, leaving favicons and other pages untouched).
- **Universal file download helper (`src/lib/download-file.ts`)**: unifies PDF, Story PNG, Wrapped PNG, `.gastromap`, JSON, CSV, GPX, KML, GeoJSON, admin backup, and ICS downloads with native Android WebView support.

### 📱 Android App
- **Dark mode system bars fix (`patch-android.mjs`)**: `setSystemBars` now also paints `contentView` and `decorView`, fixing status/navigation bar colors on Android 15/16 (edge-to-edge).
- **Real downloads to `Downloads/GastroMap/` (`patch-android.mjs`, `download-file.ts`)**: new native `window.GastroMapFiles.saveFile(...)` bridge via `MediaStore.Downloads` with a confirmation Toast so images, PDFs, and backups actually save from the WebView.
- **Remembered local profile (`localProfile.ts`, `App.tsx`)**: once your local profile is configured, tapping *Local Mode* opens straight into the app without prompting again (with a discreet *«Edit details»* link).
- **Version bump (`versionCode 705` / `0.7.4`)**: fresh version code ready for Google Play.

## [0.7.3] - 2026-12-24

### 🌐 Web / Server (Docker)
- **Generic placeholders (`SetupAdminForm.tsx`)**: replaced personal example name with `Ej. Test`.

### 📱 Android App
- **Generic placeholders (`android-app/src/App.tsx`)**: replaced personal local profile examples with `Test` and `test_fodie`.
- **Version bump (`versionCode 704` / `0.7.3`)**: fresh version code ready for Google Play.

## [0.7.2] - 2026-12-24

### 🌐 Web / Server (Docker)
- **Native multi-arch Docker builds (`docker-image-releases.yml`)**: removed QEMU emulation in favor of parallel native runners (`ubuntu-latest` + `ubuntu-24.04-arm`) with `concurrency: cancel-in-progress: true`, `timeout-minutes: 20`, and manifest merge for `:vX.Y.Z` and `:latest` (~10× faster).

### 📱 Android App
- **Native launcher icons in AAB build (`build-aab.sh`, `patch-android.mjs`)**: fixed the bug where `build-aab.sh` did not copy `assets/android-res` into the temporary build directory, leaving the default Capacitor icon; `patch-android.mjs` now resolves a fallback path and fails fast if icons are missing.
- **Native debug symbols (`android-app/scripts/patch-android.mjs`)**: added `debugSymbolLevel 'SYMBOL_TABLE'` in `defaultConfig` to eliminate the Google Play Console warning for native SQLite/SQLCipher libraries.
- **Version bump (`versionCode 703` / `0.7.2`)**: fresh version code ready for uploading the clean `.aab` with the proper GastroMap icon to Google Play.

## [0.7.1] - 2026-12-24

### 🌐 Web / Server (Docker)
- **Server security & hardening**:
  - **Eliminated Stored XSS in Leaflet (`MapView.tsx`, `LinkifiedText.tsx`, `map-icons.ts`)**: full HTML escaping in popups, linked notes, and `ms:` map pins.
  - **IDOR guards & validation in interactions (`interactions.ts`)**: enforced `getPlacePermissions()` on all personal actions, `0–10` rating bounds, and `2,000`-character limits on private notes and comments.
  - **Endpoints & Docker (`api/health`, `api/version`, `api/admin/backup`, `rate-limit.ts`, `docker-compose.yml`, `next.config.ts`)**: `/api/health` now returns `app: "gastromap"` without exposing internal PostgreSQL/PostGIS versions; `?force=true` on `/api/version` restricted to `admin`; `25 MB` backup upload cap; per-bucket expiration and `10,000`-entry cap in rate limiter; PostgreSQL bound to `127.0.0.1`; automatic `HSTS` in production over HTTPS.
  - **Database & sessions (`schema.ts`, `auth.ts`)**: added indexes on `sessions` (`user_id`, `expires_at`) and `sharing_group_members` (`user_id`), plus periodic cleanup of expired sessions.
- **Redesigned editorial PDF with ES/EN support (`src/lib/pdf.ts`)**: new GastroMap orange header banner with clickable `https://gastromap.duckdns.org/` link, accented venue cards, numbered badges, price pills, occasions, `#tags`, clean clickable Google Maps links, and updated footer.
- **Readable categories & cleaner maps (`lists.ts`, `gastromap-format.ts`, `PublicGuideView.tsx`, `PlacesExplorer.tsx`)**: server-exported lists resolve readable category names (`occasions`), default viewer URL is `https://gastromap.duckdns.org/view`, and connecting route lines were removed from guide and explorer maps.
- **Performance & CI/CD (`MapView.tsx`, `PlaceCard.tsx`, `explorer-filters.ts`, `docker-image-releases.yml`, `scripts/security-check.mjs`)**: `markerMetaRef` caching on the map, on-demand loading of `share-card-image` / `qr`, `key={place.id}`, deferred offline cache writes, removed unused `lucide-react` and duplicate Leaflet CSS imports, `security:check` expanded to `android-app/src/` and `landing/`, and multi-arch Docker images (`linux/amd64` and `linux/arm64`) published on every `v*` tag as `:vX.Y.Z` and `:latest`.
- **Reorganized menu & Android link (`UserHeader.tsx`)**: 4 clear sections in the dropdown menu, restored **Donate with PayPal** (web/Docker only, never inside Google Play), and moved «Download Android App» into the user menu (Android browsers only).
- **Landing & static viewer (`landing/index.html`, `landing/script.js`, `landing/view.html`, `landing/view.js`)**: dropped redundant `#preview` and `#compare` sections, focused Hero CTAs, refreshed 7-question FAQ, added `#two-modes`/`#sharing` nav links, rendered/searched categories and `#tags` in `/view`, and added anti-DoS limits (`500` stops, `12s` timeout, `2 MB` max).

### 📱 Android App
- **Local Mode Admin panel (`android-app/src/local/LocalAdminView.tsx`)**: new lightweight `/admin` view accessible from the menu to manage **Places** (search, details & bulk delete), **Categories & Tags** (add, delete, merge categories/tags & clean empty), and **Data & Backup** (export JSON, load sample spots with sample lists & reset local data), hiding server-only sections.
- **Editable local profile without password (`localProfile.ts`, `EditProfileModal.tsx`, `shims/actions/users.ts`)**: optional name, `@username`, and email picker on Local Mode setup, editable anytime from the menu; hides «Change password» in Local Mode, uses real `locale`, and shows **`Admin`** badge (instead of `Superadmin`).
- **Local lists & `gastromap://import` deep link (`shims/actions/lists.ts`, `localStore.ts`, `App.tsx`)**: fixed `Cannot read properties of undefined (reading 'includes')` by always returning `placeIds` and `canManage: true`, exported categories and `#tags` from local lists, and added direct import from the web viewer with deduplication and import summary.
- **Real server verification & quick mode switching (`App.tsx`, `AndroidBackToLocalBanner.tsx`, `login/page.tsx`)**: validates `/api/health` (`app: "gastromap"`) with an `8s` timeout before connecting; mode-switcher appears in the menu and `/login` **only** inside the Android app WebView; simplified copy to «Connect to my server».
- **Monetization, UX & unified build (`monetization-bridge.js`, `patch-android.mjs`, `build-aab.sh`, `android-apk.yml`)**: `hideBanner()` hides AdMob when switching to a server; removed silent `available[0]` purchase fallback; removed `key={local-rev}` to avoid remounting Leaflet on every click; hidden «Log out», skipped `fetch("/api/version")`, and removed duplicate Export backup button in Local Mode; alerts on `localStorage` quota errors; restored dynamic-version footer; shared `patch-android.mjs` between `build-aab.sh` and GitHub Actions; ignored `android-app/www/` in Git.
- **Optimized bundle (`LocalDocsRoute.tsx`, `vite.config.ts`, `App.tsx`)**: lazy-loaded `DocsViewer`/`.MD`, `LocalAdminView`, `NewPlaceForm`, and `en.json`, plus Vite `manualChunks` (main bundle reduced from `410.9 kB` to **`210.4 kB` gzip**).

## [0.7.0] - 2026-12-24

### ✨ Static List Viewer, Story PNG & `.gastromap` Format
- **Serverless static list viewer (`landing/view.html`, `landing/view.js`, `src/app/view/route.ts`)**: opens shared lists straight in the browser via compressed URL hash (`view.html#<hash>` with standalone URI-safe LZString) or external JSON (`?src=https://...`), powered by keyless OpenStreetMap Leaflet tiles, dark mode, full addresses, and an app funnel bar.
- **Story PNG list export (`1080×1920`, 9:16)** (`src/lib/share-card-image.ts`, `ListsModal.tsx`, `PublicGuideView.tsx`): client-side Canvas generator for Instagram Stories / WhatsApp with safe margins, up to 8 numbered stops + `+N` indicator, optional QR pointing to `/guide/[slug]`, and 3 themes (`Warm`, `Dark`, `Light`).
- **Standard `.gastromap` schema (`src/lib/gastromap-format.ts`)**: Zod-validated portable JSON format compatible with `landing/view.html`, plus a **Serverless link** (`view.html#hash`) button in My Lists and public guides, covered by `tests/gastromap-format.test.mjs`.

### 🌐 Redesigned Landing & Official Google Play URL
- **Two ways to use GastroMap (`#two-modes`) & comparison table** (`landing/index.html`, `landing/script.js`, `landing/styles.css`): clearer jargon-free Hero, side-by-side **Personal Map (Android App)** vs **Group Mode (Self-Hosted / Docker)** cards, comparison table clarifying that **polls/voting are Docker-only**, new **How list sharing works** section (`#sharing`), and a footer link to `view.html`.
- **Official Google Play listing**: updated all Android download CTAs to `https://play.google.com/store/apps/details?id=com.alebupal.gastromap`.
- **Removed Railway references**: deleted `railway.toml` and removed active Railway mentions across `next.config.ts`, landing, Android app, and documentation.

### 📱 Android Improvements & Fixes (`v0.7.0` / `versionCode 700`)
- **Native app icons (`android-app/assets/android-res/`)**: pre-generated mipmaps and adaptive icons (`#ea580c`) copied directly by `build-aab.sh` without requiring ImageMagick inside Docker.
- **Edge-to-edge fix on Android 15/16 (API 36)**: added `WindowInsets` (`systemBars()`, `displayCutout()`, `ime()`) to `MainActivity.java` in `build-aab.sh` so the header never overlaps the status bar clock or battery icons.
- **Improved mode selector & quick switching (`android-app/src/App.tsx`)**: clearer onboarding cards (`No account · Free` vs `Docker · Ad-free`), one-tap public demo shortcut, and a persistent **«Switch to server»** bar in Local Mode.
- **Open Core monetization flags (`src/lib/monetization.ts`)**: added `AppEdition` (`oss` / `playStore`), `resolveAppEdition()`, and automatic ad blocking when connected to a self-hosted server (`isServerMode`).

### 🧹 Modular Refactor
- **Reduced large files**: extracted static demo seed data from `src/lib/demo-auto-reset.ts` (`3,261 → 1,996` lines) into `src/lib/demo-seed-data.ts`, and extracted the quick export action bar from `ListsModal.tsx` into `src/components/profile/ListExportActions.tsx`.

## [0.6.1] - 2026-12-22

### 🐛 Landing & Legal Routes Fixes
- **Clean `/privacy` and `/terms` routes** (`src/app/privacy/route.ts`, `src/app/terms/route.ts`, `src/app/landing/[asset]/route.ts`): added `privacy.html` and `terms.html` to `ALLOWED_ASSETS`, enabled extensionless `/privacy` and `/terms` routes, and updated internal link rewrites.

## [0.6.0] - 2026-12-22

### 📱 Dual Android App (Offline Local Mode + Connect to Server)
- **Full GastroMap UI on Android (`android-app/`)**: Vite + React + Capacitor mobile shell reusing the real web components (`PlacesExplorer`, `PlaceCard`, `MapView`, `NewPlaceForm`, `ListsModal`, `StatsModal`, `RandomPickerModal`, `DocsViewer`) running 100% offline with local storage.
- **Mode capability gating (`app-capabilities.ts`, `app-mode.tsx`)**: Local Mode unlocks the complete Personal Map (Leaflet map, filters, standout dishes, lists, and roulette) while gating server-only features (groups, polls, activity feed, Explore, and admin), with a switch-to-server option inside the user menu.
- **Keyless Google Maps shortlink resolution (`android-app/src/shims/actions/places.ts`)**: native resolution via `CapacitorHttp` bypassing `consent.google.com`, clean splitting of place name vs. street/postcode/city, forward and reverse geocoding via Nominatim (OpenStreetMap), abbreviation cleanup (`C.`, `C/`, `Avda.`, `Pza.`), and keyword-based occasion auto-detection.
- **Native maps navigation & local backups**: launches Google Maps (`geo:`) and Waze natively on Android, hardware back-button support, offline `/docs` viewer, pre-switch export prompt, native Web Share API JSON backup export, and a gentle backup reminder every 5 new places.
- **Optional Android monetization & split licensing (`android-app/LICENSE`)**: native-only AdMob + RevenueCat Play Billing layer (never shown on web/Docker) and proprietary licensing for `android-app/` while keeping the server under `GPL-3.0`.
- **Disabled installable web PWA**: removed the installable web manifest in favor of the Android app, adding an Android app link on mobile Android browsers and updated CTAs/plans on the landing page (`landing/index.html`).

## [0.5.4] - 2026-12-17

### 🖼️ Open Graph Preview Cards for Invites & Shared Places
- **Rich link previews in WhatsApp, Telegram & iMessage** (`src/app/groups/join/[token]/opengraph-image.tsx`, `src/app/groups/join/[token]/page.tsx`, `src/app/p/[id]/og/route.tsx`, `src/app/p/[id]/page.tsx`): sharing a group invite (`/groups/join/[token]`) or public place link (`/p/[id]`) now renders a dynamic `1200x630` card displaying the group name, inviter, member/place counts, or venue city and price tier (protected by HMAC `?s=` token and never exposing private notes or comments).

### 📱 PWA App Shortcuts & Offline Travel Lists
- **Home-screen quick shortcuts** (`public/manifest.json`, `PlacesExplorer.tsx`): long-press the installed GastroMap icon on Android or desktop to jump straight into **Add place** (`/new`), **Random roulette** (`/?random=1`), **Active polls** (`/?polls=1`), or **My lists**.
- **Prepare list for offline travel** (`src/lib/offline-lists.ts`, `ListsModal.tsx`): pre-cache any trip itinerary or list in the browser with progress feedback so all stops remain accessible without mobile data or in airplane mode.

### 📊 Top Dishes Ranking & Smart Tag Merging
- **Top dishes in Stats** (`StatsModal.tsx`, `src/lib/actions/stats.ts`): new ranking section inside `📊 Stats` showing the highest-voted dishes in the current workspace and where to order them.
- **Smart & batch tag merging** (`TaxonomyManager.tsx`, `src/lib/taxonomy-merge.ts`, `src/lib/actions/taxonomy.ts`): automatically detects duplicate tag clusters (e.g. `#tapas` / `#tapa`) and lets admins batch-merge multiple tags into a target tag while preserving all venue associations.

### 🧹 PWA Simplification (Web Push Removed)
- **Removed Web Push & VAPID system** (`drizzle/0024_drop_web_push.sql`): removed `push_subscriptions`, `/api/push/*`, `src/lib/push.ts`, `PushNotificationCard.tsx`, and the `web-push` dependency to keep the PWA lightweight and reliable across mobile platforms.

## [0.5.3] - 2026-12-14

### 🎯 Combinable Experience Filters
- **Combine *To discover*, *Want to go* & *Favorites* simultaneously** (`explorer-filters.ts`, `saved-filter-criteria.ts`, `DecisionAssistantModal.tsx`, `MobileFilterBar.tsx`, `PlacesExplorer.tsx`): *Favorites* (`onlyFavorites`) and *Want to go* (`onlyPending`) now work as independent toggles alongside *To discover* (`untried`) or *Visited* (`visited_by_me`) across desktop, mobile bar, and the filter assistant.
- **URL & Saved Filter Persistence**: combined selections sync to query parameters (`?exp=untried&pending=1&fav=1`) and saved filters while staying backwards-compatible with legacy links and saved presets.

## [0.5.2] - 2026-12-11

### 🍽️ «What to order» (Standout Dishes, Votes & Filter)
- **Structured dish picks per venue** (`place_dishes`, `place_dish_votes`, migration `0022_place_dishes.sql`, `PlaceDishesSection.tsx`): suggest signature dishes and upvote them with a visual `thumb_up` button to see what to order at a glance, with automatic normalized deduplication.
- **Card badge (list & grid) and dish filter**: displays the top voted dish in `PlaceCard` across list, grid, and compact modes, indexes dish names in global search, adds the **«What to order (Dishes)»** selector + **«🍽️ With standout dishes»** toggle in `DecisionAssistantModal` (saved filter compatible), and seeds sample dishes in `demo-auto-reset.ts`.

### 🔔 Native PWA Web Push Notifications (Self-Hosted VAPID)
- **Zero-cost self-hosted Web Push** (`push_subscriptions`, migration `0023_web_push.sql`, `src/lib/push.ts`, `/api/push/*`, `public/sw.js`): automatically generates and stores VAPID keys in `app_settings` (or reads `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` from `.env`) with no third-party push providers.
- **Group alerts & per-device controls**: notifies group members when a new venue is added or a live poll opens (auto-pruning `404`/`410` subscriptions), with per-device toggles and test alert button inside `EditProfileModal` (`PushNotificationCard.tsx`).

### 📱 Mobile Experience
- **Quick «For right now» chip on mobile**: added the time-aware **«For right now»** preset pill to `MobileFilterBar.tsx` matching the desktop bar.

## [0.5.1] - 2026-12-11

### 🚀 One-Click PaaS Deploy Readiness (Railway, Render, Zeabur)
- **Automatic PaaS origins in `next.config.ts`**: automatically registers `RAILWAY_PUBLIC_DOMAIN`, `RAILWAY_STATIC_URL`, `RENDER_EXTERNAL_HOSTNAME`, `RENDER_EXTERNAL_URL`, `ZEABUR_WEB_DOMAIN`, and `ZEABUR_PUBLIC_DOMAIN` inside `serverActions.allowedOrigins`.
- **Deploy templates & guide**: added `render.yaml` (Render Blueprint with auto-generated `SESSION_SECRET` and `/api/health` check), `railway.toml`, and `docs/ONE_CLICK_DEPLOY.md` detailing the app + PostGIS setup.

### 🔐 Clearer Registration Validation & Unified Group Invite Signup
- **Live password requirements & unified validation**: extracted `src/lib/registration-validation.ts` and `PasswordRequirementsHint` across all signup forms (`PublicRegisterForm`, `RegisterInviteForm`, `JoinGroupClient`, and `auth.ts`), surfacing clear character-count hints (`minimum 8 characters`) and explicit error messages instead of silent HTML5 blocks.
- **Single invite link for new users & groups**: `/groups/join/[token]` no longer redirects unauthenticated users away to `/login`; newcomers can now create their account and join the invited group in one step via `registerWithGroupInviteAction` (including Personal Map setup), even when public registration is disabled.
- **Automatic invalidation after use**: both platform registration links (`/invite/[token]`) and group invitations (`/groups/join/[token]`, defaulting to 1 use) are now invalidated immediately once redeemed.
- **«Dismiss all» on post-visit reminders**: when multiple visited places are unrated, `PostVisitReminderCard` now includes a **«Dismiss all»** button to hide them all in one tap.

## [0.5.0] - 2026-12-11

### 🌐 Landing Page Refresh
- Four new feature cards (Explore with upvotes, smart & saved filters, PNG/WhatsApp share cards, chat import & post-visit rating) in ES/EN, plus expanded `meta description` and JSON-LD `featureList`.

### ✨ Smart Presets, Shareable PNG Cards & WhatsApp Text Import
- **Smart «For right now» Preset** (`src/lib/smart-presets.ts`): one-tap filter that automatically selects occasions matching the user's current time of day (breakfast, tapas, lunch, dinner, drinks) and hides closed places.
- **«Group gems» Radar** (`onlyGroupGems`): quick counter pill surfacing places rated `8+` by other group members that you haven't tried yet.
- **Downloadable PNG Share Cards** (`src/lib/share-card-image.ts`): new *Download image (PNG)* action inside `PlaceCard` and `RandomPickerModal` (single winner & full evening plan) generating a `1080×1350` shareable card for WhatsApp/Stories.
- **WhatsApp / Notes Freeform Importer** (`src/lib/whatsapp-import.ts`): the bulk paste area in `ExportImportModal` now also extracts venue names, cities (`Name (City)` / `Name - City`), and brief notes mixed alongside Maps links or coordinates.

### ✨ Gentle Post-Visit Rating Reminder
- **One-tap Post-Visit Prompt («How was...?»)**: When marking a place as *Visited* without a personal rating (or when having unrated visited venues), a discreet card appears at the top of the explorer allowing you to rate it from `1` to `10` in one tap, optionally attach a quick private note (with IndexedDB offline queue fallback), or dismiss the reminder.

### 🛡️ Technical Audit, Security & Maintainability
- **CI Preflight Gate**: Added a required `preflight` job (`npm run preflight`) before building and publishing Docker images in `docker-image-branches.yml` and `docker-image-releases.yml`.
- **Hardened CSP (`Report-Only`)**: Added `Content-Security-Policy-Report-Only` in `next.config.ts` covering `default-src`, `script-src`, `style-src`, `font-src`, `img-src`, and `connect-src`.
- **Default `admin / admin` Warning in `/admin`**: Displays a critical security banner inside `/admin` with a direct shortcut to Users whenever the `admin` account still uses the default password outside auto-resetting demo mode.
- **Zod Limits & Explorer Filter Refactor**: Added Zod length/item-count validation in `saved-filter-criteria.ts` and `createSavedFilterAction`, and extracted pure filtering/sorting logic from `PlacesExplorer.tsx` into `src/lib/explorer-filters.ts`.
- **Observability & Strict Typing**: Added `src/instrumentation.ts` (structured JSON `onRequestError`), removed `any` types in `src/lib/geocoding.ts` and `src/app/api/admin/backup/route.ts`, and added unit tests for real filtering and Zod limits in `tests/explorer-and-security.test.mjs`.

## [0.4.9] - 2026-12-10

### 🐛 Saved Filters Fix (`PlacesExplorer`)
- **Full persistence and restoration for all active explorer filters**:
  - Fixed a bug where saved filters omitted **Countries** (`selectedCountries`), **Cities / Provinces** (`selectedCities`), **Towns / Municipalities** (`selectedTowns`), **Minimum rating** (`minRating`), **«Plan with friends»** criteria (`selectedFriendIds`, `friendsFilterMode`, `includeMeWithFriends`, `onlyAddedByMe`, `onlyGroupUntried`), **Spaces** (`selectedSpaceFilterIds`), and **Show closed** (`showClosedPlaces`).
  - Introduced shared helpers `buildSavedFilterCriteria` / `normalizeSavedFilterCriteria` (`src/lib/saved-filter-criteria.ts`) with backwards-compatible normalization for legacy demo keys (`prices`, `occasions`, `country`, `city`), automatic page reset to page 1 when applying a saved preset, and cleanup of unrelated active filters.

## [0.4.8] - 2026-12-10

### 📱 Mobile Responsive Fix for Landing Page (`landing/styles.css`)
- **Eliminated unintended horizontal scroll on narrow mobile screens**:
  - Updated grid tracks to `minmax(0, ...)` across `.hero-grid`, `.deploy-grid`, `.demo-split`, `.cards-grid`, `.steps-grid`, `.docs-grid`, `.docs-layout`, and `.live-demo-accounts`, paired with `min-width: 0; max-width: 100%;` on child containers (`.deploy-copy`, `.code-window`, `.app-shell`, `.live-demo-shell`, `.demo-account-card`) so `<pre>` and `.cmd-box` blocks scroll internally without stretching the viewport.
  - Added `overflow-x: clip; max-width: 100%;` on `html` / `body` (preserving sticky header behavior) and clean flex wrapping on `.hero-badge` and `.demo-cred-row`.

## [0.4.7] - 2026-12-10

### 📍 Enhanced Duplicate Detection & Live «Add as Extra Address» in `/new`
- **Unified space & multi-branch matching (`findSpaceCandidateMatches`)**:
  - Live detection while typing/pasting in `/new` and server-side confirmation before saving now share a unified matcher across both primary venues (`places`) and existing secondary branches (`place_locations`), covering exact Maps links/place IDs, brand base names (`hasSameNormalizedPlaceName`), fuzzy name overlaps, and close physical proximity (`<= 120 m`).
- **One-click «Add as extra address» right from live suggestions**:
  - Every live suggestion in `/new` now shows the existing branch count badge (`📍 N branches`), opens the target venue in a new tab (`/?focus=<id>`), and exposes an **«Add as extra address»** action directly without waiting for final form submission.

## [0.4.6] - 2026-12-10

### 🔒 Auto-Resetting Demo Tamper Protection Against Public Superadmin Visitors
- **Immutable Server Environment Lock (`.env` / Docker)**:
  - Added optional environment variables `DEMO_AUTO_RESET_ENABLED=true`, `DEMO_AUTO_RESET_LOCKED=true`, `DEMO_AUTO_RESET_INTERVAL_MINUTES=60`, and `DEMO_AUTO_RESET_SCOPE=full_instance` so host operators can enforce auto-reset without allowing visitors logged in as `admin / admin` to disable or alter it from `/admin`. With `DEMO_AUTO_RESET_ENABLED=true`, fresh instances self-seed and schedule the reset loop automatically.
- **Optional Master PIN / Passphrase Lock from `/admin > Demo Data`**:
  - When configuring auto-reset from the UI, administrators can optionally set a **Master lock PIN** (stored as an **Argon2id** hash under `demo_auto_reset_lock_hash`, never exposed to the client or exported in JSON backups).
- **End-to-End Server Enforcement When Locked**:
  - Prevents disabling or editing auto-reset settings (`configureDemoAutoResetAction`), deleting demo data (`deleteDemoPlacesAction`), wiping the app (`resetApplicationAction`), tampering with `demo_auto_reset_*` keys via `saveSettingAction`, or overwriting the database via backup restore (`POST /api/admin/backup`) while keeping **«Reset demo now»** available.
- **Docker CLI Emergency Unlock**:
  - Added `--unlock-demo` to `scripts/reset-admin-password.mjs` (`docker compose exec app node scripts/reset-admin-password.mjs --unlock-demo`) to clear a forgotten UI PIN lock from the server console.

## [0.4.5] - 2026-12-10

### 🌟 New «Explore Public Lists» Section (`/explore`), «Up» Votes & Group Import
- **Community directory at `/explore`**:
  - Dedicated discovery view listing all published guides across the instance with keyword search (title, description, city, or venue) and an **«Itineraries only»** toggle.
- **Community «Up» votes (`place_list_votes` — migration `0021_place_list_votes.sql`)**:
  - Signed-in users can toggle **Up** votes both from `/explore` cards and directly in public guide headers (`/guide/[slug]`) with instant optimistic UI updates and full JSON backup/restore support.
- **Smart sorting & timeframe filters**:
  - Switch between **🔥 Trending** (recency-weighted score balancing recent votes and list freshness), **🕒 Recent**, and **🏆 Top voted**, combined with timeframe filters (**Today**, **This week**, **This month**, **This year**, **All time**).
- **One-click «Import to my group» or individual place import**:
  - Import any public list directly into your Personal Map or any shared group—adding missing venues cleanly without duplicates while also creating an editable private copy of the list/itinerary.
  - Added an **«Add to my map»** action directly inside **each restaurant card** on public guides (`/guide/[slug]`), letting signed-in users pick whether to import that single spot (including extra branches and duplicate checks) into their Personal Map or a chosen group.
- **Admin feature toggle & Comprehensive Multi-group Demo showcase**:
  - Configurable from `/admin > System & Audit > General & Access` (*Public «Explore Lists» Section*, disabled by default for small instances and automatically enabled when generating Demo data).
  - Expanded demo showcase featuring **4 distinct friend groups** (`Grupo Demo Gastro`, `Ruta Gastronómica España`, `Viajeros Foodie & Brunch`, and `Mesa Especial & Vinos`), **41 group venues + Personal Maps + 1 recoverable Trash item**, **7 public guides across different authors and spaces** (including a Personal Map guide and a 100% Madrid-based *Ruta Fin de Semana en Madrid*) with staggered Up votes, active invite tokens, **1 pending join request**, and **both open and closed polls**.

### 🔒 Security & Dependencies
- Updated transitive development dependencies via `overrides` in `package.json` and `package-lock.json`: bumped `cross-spawn` (`7.0.6` -> `7.1.2`) and `minimatch` under `@typescript-eslint/typescript-estree` (`11.0.9` -> `11.0.12`), resolving all 3 open Dependabot alerts (`npm audit`: `0 vulnerabilities`).

### 🛠️ Docker Superadmin Recovery & Demo Login Upgrades
- **Docker CLI Superadmin password reset (`scripts/reset-admin-password.mjs`)**:
  - Added a standalone script packaged in the Docker runner stage (`docker compose exec app node scripts/reset-admin-password.mjs`) and mapped to `npm run admin:reset-password` to list admin accounts, set a custom or `--generate`d Argon2id password, re-activate disabled admins, and revoke prior sessions.
- **Ready-to-use `admin / admin` & `demo / demo` accounts whenever Demo Mode is enabled**:
  - Enabling demo mode ensures both a Superadmin (`admin / admin`) and a standard user account (`demo / demo`) exist in `Grupo Demo Gastro`, now seeding a **comprehensive showcase pack** highlighting every GastroMap feature: **27 group venues** (4 multi-branch establishments across `place_locations`, 1 same-name pair ready to test in *Data health*, and 1 permanently closed spot), **Personal Maps** for both `admin` and `demo`, a **multi-day Trip Itinerary & public guide** (`/guide/demo-ruta-madrid`), a **rule-based Autolist**, and a **live open group poll**.
  - Full-instance resets (**Entire instance / public sandbox**) also wipe custom `occasions` and `tags`, returning the whole app exclusively to the clean showcase dataset.
  - `/login` now displays both credentials plus 1-click autofill buttons whenever Demo Mode is enabled (for both `demo_only` and `full_instance` modes).

### 🌐 Landing SEO, Live Demo Credentials & Dual-Domain Optimization
- **Live Demo showcase & copyable credentials in `landing/`**:
  - Highlighted `https://demo.gastromap.duckdns.org/` across navbar, hero, and a dedicated live-demo section with copyable cards for both Superadmin (`admin/admin`) and Regular user (`demo/demo`), plus direct links to `https://gastromap.duckdns.org/` added to every footer inside the web app.
- **Comprehensive SEO**:
  - Added `canonical`, `hreflang`, `robots`, `keywords`, Open Graph/Twitter cards backed by PNG social preview `landing/og-image.png` (`1200×630`) + `landing/og-image.svg`, real `landing/favicon.png` (`192×192`), JSON-LD (`WebSite`, `SoftwareApplication`, `FAQPage`), `landing/robots.txt`, `landing/sitemap.xml`, `skip-link`, back-to-top button, and dynamic ES/EN `<title>` / meta updates.
  - Added `noindex, nofollow` metadata in `layout.tsx`, host-aware `src/app/robots.ts`, and `X-Robots-Tag` headers on non-landing hosts so `demo.gastromap.duckdns.org` never competes with the main landing in search results.
- **Dual-domain routing (`gastromap.duckdns.org` & `demo.gastromap.duckdns.org`)**:
  - Added CORS support on `/api/docs/[type]`, proxy-friendly `allowedOrigins` for Server Actions in `next.config.ts`, `metadataBase` in `layout.tsx`, binary PNG + host-aware URL rewriting on `/landing/[asset]`, and `.env.example` variables.

### 📍 Branch Picker When Locating Multi-Location Venues on the Map
- Clicking **Map** on any card with multiple grouped addresses now opens a popover to center a specific branch (`<placeId>` or `<placeId>::loc::<locId>`) or **«View all locations»** (`<placeId>::all`) to fit all branches cleanly in Leaflet (`src/lib/map-focus.ts`), alongside per-branch locate buttons inside the card's expanded branch list.

## [0.4.4] - 2026-12-10

### 🏪 Multi-Address / Branch Venues & Smart Grouping
- **Group branches into a single place card (`place_locations`)**:
  - Combine venues sharing the same brand or name into a single card sharing public notes, community comments, personal ratings, statuses (*Want to go* / *Visited*), favorites, occasion plans, tags, lists, and group polls.
  - When adding a new venue (`/new`), if a matching name or brand base exists in the destination space, prompts immediately to **«Group here»** as an additional branch or **«Save as separate venue»**.
  - Expanded brand-base and prefix matching (`extractBrandBaseName` and `hasSameNormalizedPlaceName`): recognizes branch qualifiers in parentheses, separators, and neighborhood/zone suffixes (e.g. `Mostaza Green Burger (Granada - Centro)` / `(Granada - La Zubia)`, `Los Manueles | Reyes Católicos` / `Los Manueles Monjas del Carmen`, `Bar Aliatar` / `Bar Aliatar Caleta`) while preventing generic false positives.
  - **Upgraded *Data health* (`DataHealthPanel` & `PlacesTableManager`)**:
    - Added **🏪 Same name** filter and **multi-place batch grouping/merging** in a single step (preselecting the entire cluster from *Data health*, row buttons, or *Active places* bulk selection), complete with primary card selection and editable final name.
    - Added persistent **Dismiss** actions (`place_match_dismissals`) and a **Dismissed (N)** drawer with **Restore** so space admins can hide false positives permanently across sessions.
  - **Cards, Edit Modal, Map, Filters & Public Venue Links**:
    - Expandable branch selector (`📍 N branches`) on place cards with direct Maps links and address copy, plus branch selection inside the **Directions** popover.
    - **Addresses / Branches** section in `EditPlaceModal` to add, delete, or promote any secondary branch to primary.
    - Dedicated Leaflet pins for both primary and extra locations (`extraLocations`) with unified card hover highlights, facets (country/city/town), universal search, minimum distance calculation, `/p/[id]` public links, and JSON backup inclusion (`place_locations` and `place_match_dismissals`).

### 🧪 Generic Demo Pack & Auto-Resetting Demo
- **Generic Demo Data & standard `admin / admin` credentials**:
  - Replaced demo fixtures with 24 generic venues (Spain & worldwide), 5 `*_demo` accounts, saved filters, and a clean `admin / admin` demo account with zero personal references.
- **Auto-resetting Demo (`/admin` → *System & Audit* → *Demo*)**:
  - Added a dedicated scheduler card to reset the demo automatically every `30 min`–`24 h` alongside an instant **Reset demo now** trigger, two scope modes (**Demo environment only** preserving custom spaces vs. **Entire instance / public sandbox**), concurrency-locked server scheduler, and an optional login credentials notice shown exclusively when full-instance sandbox mode is active.

### 🌐 Static Landing Page (`/landing`) & Standalone Docs Viewer
- **New landing page in `landing/` served at `/landing`**:
  - Dependency-free HTML5 + CSS3 + vanilla JS landing page (included in Docker and standalone builds) with `ES` / `EN` switching, light/dark themes, interactive mini-explorer + synchronized SVG map & *Where to go?* roulette, copyable Docker Compose setup, FAQ accordion, and prominent **Donate** CTAs across navbar, mobile menu, and a dedicated support section.
  - **Standalone landing documentation viewer (`/landing/docs.html`)**: browse **Documentation**, **README**, and **Changelog** inside the landing's own navigation (*← Back to landing*) without mixing in app explorer controls.

### 🔧 Fixes & Ergonomics
- **Group invite QR codes**: fixed ISO/BCH format bits (including long-URL versions ≥ 7) for reliable mobile camera scanning (`src/lib/qr.ts`).
- **Platform invites (`/invite/[token]`)**: fixed registration flow to initialize the Personal Map with default plans, clear prior/impersonation sessions cleanly, and support reusable open invite links.
- **Local disk `/docs` reader**: reads `.MD` documentation directly from local disk inside Docker without external GitHub fallbacks, plus `?lang=es|en` query support.
- **Mobile & form UX**: fixed the «Viewing shared group» banner inside *How it works?* on mobile and enabled vertical mouse resizing (`resize-y`) on *Brief description* and note textareas.

## [0.4.3] - 2026-12-03

### 📱 Mobile Experience, Dynamic Status Bar & Visual Fixes
- **Theme-synced mobile status bar (`theme-color` & `color-scheme`)**:
  - Dynamic updates to `<meta name="theme-color">` (`#faf8ff` in light mode and `#0b1120` in dark mode), `color-scheme`, and root `html` background before first paint (`layout.tsx`), on manual theme toggle, and on OS theme changes (`ThemeProvider.tsx`), alongside aligning `manifest.json` to `#0b1120`.
- **Explorer & cards on mobile and desktop (`PlacesExplorer`, `PlaceCard`, `ScrollToTop`, `page.tsx`)**:
  - Fixed clipping on the desktop collapse-map button and excessive bottom whitespace.
  - Restored `ScrollToTop` listening to both `window` and the internal list scroll container, positioned cleanly above the mobile bottom navigation bar.
  - On mobile: true **2-column `Grid`** layout clearly distinct from `List`, **page-size selector** (`5 / 10 / 20 / 50 / All`), **exploration progress bar**, horizontal **saved filters** strip, and portaled card menus (`Directions`, `Share`, `⋮`) with safe bottom clearance and internal scrolling without accidental dismissal.
- **Touch ergonomics, map & mobile navigation**:
  - Prevented iOS auto-zoom (`font-size: 16px` on form controls below `640px`) and unwanted virtual keyboard popups on searchable selects on touch devices.
  - Fixed `MobileBottomNav` **Menu** trigger behavior (preserving scroll position and preventing false outside-click closes) and restricted the header mobile search icon to `/`.
  - Styled Leaflet popups for dark mode, suppressed floating map popups on mobile when the bottom card is shown (avoiding double overlays), and restored mobile map drag/touch lock after exiting fullscreen.
  - Added `safe-area-inset-bottom` spacing, `sticky` mobile headers (`overflow-x-clip`), and responsive layouts/drawers across forms (`/new`, `EditPlaceModal`), modals (`PlaceCommentsThread`, `RandomPickerModal`, `GroupPollsModal`, `GroupActivityModal`, `StatsModal`), public guides (`/guide/[slug]`), `/docs`, `/admin`, and `/group-admin`.

## [0.4.2] - 2026-12-03

### ✨ Visual Polish, View Modes & Map
- **Combinable view modes (`List` / `Grid` + `Compact`), wide catalog mode & persistent 5-per-page pagination**:
  - Combinable view controls in the explorer to pick **List** or **Grid** (up to **3 columns** with the map open on `2xl` and up to **4 columns** when **Hide map** is active on desktop) inside a sticky control bar featuring an **exploration progress micro-bar**, independent **Compact** toggle (**Compact Grid**), and dedicated **Directions**, **Share**, and sectioned **`⋮`** card menus.
  - Card, map & UX polish: **clickable occasions, `#tags`, and cities** on cards to filter on tap (highlighted when active), progressive price-range color badges (emerald → teal → amber → purple), left-border state accents (**Visited**, **Pending**, **Closed**), primary-occasion avatars, comment badges and group average ratings in dense modes, synchronized map-pin highlight & name **tooltips** on pin hover, **Dark map layer (no API key)** automatically synced with the app's light/dark theme (preserving Satellite), and *Skeleton* loading screens (`loading.tsx`) on `/`, `/admin`, and `/group-admin`.
  - Added **5 items per page** (`5 / page`) across the main explorer and all `/admin` / `/group-admin` tables and lists (including **Group members** with a quick search input, **Invitation links**, **Data health**, and **Trash**), persisting both the chosen view mode and each view's page size in `localStorage`.

### 🛡️ Duplicate Prevention & Cleanup
- **Stronger place identity matching (`src/lib/place-identity.ts`)**:
  - Expanded `matchPlaceIdentity` to catch duplicates by normalized name + wider GPS tolerance (up to `150 m` for fuzzy names and `500 m` for exact names, handling Google Maps vs. OpenStreetMap offsets), **same name and normalized street address** (ignoring street prefixes like `Calle`, `Av.`, `Plaza`, without misflagging distinct branches on different streets of the same city), and **exact name in the same city** (ignoring country suffixes, within `1.5 km`).
  - Added `findDuplicateGroupsInSpace` to identify suspicious pairs inside the same group or Personal Map.
- **Server-side duplicate guard with explicit confirmation (`createPlaceAction` + `NewPlaceForm`)**:
  - `createPlaceAction` now checks for matching venues in the destination space before inserting (`googlePlaceId`, `mapsUrlKey`, name+distance, name+address, or name+city) and blocks accidental duplicates unless explicitly confirmed.
  - `NewPlaceForm` surfaces the matching place(s) with catalog links and requires an explicit **«Save anyway»** confirmation (`confirmDuplicate=1`).
- **«Potential duplicates» filter & direct merge inside *Data health***:
  - Added a **🔀 Potential duplicates** filter chip in `DataHealthPanel` (included in `/admin` and `/group-admin` *Data health* counters) listing conflicting venues with **Original (oldest)** vs **Probable duplicate** badges alongside a one-click **«Merge»** action that opens the merge modal with the target preselected.

### ⚡ PWA Cache & Development
- **Automatic PWA cache busting & clean local development**:
  - Version-scoped Service Worker caches (`public/sw.js?v=X.Y.Z` tied to `package.json`), `Cache-Control: no-cache, no-store, must-revalidate` headers on `/sw.js` and `/manifest.json`, automatic client refresh when a new production build takes control, and automatic Service Worker unregistration/cache cleanup in local development (`next dev`).

## [0.4.1] - 2026-12-03

### 🔒 Security
- **Cryptographically secure randomness (CSPRNG, CWE-338)**:
  - Added [`src/lib/random.ts`](src/lib/random.ts) powered by `crypto.getRandomValues` (compatible with both HTTP/HTTPS browsers and Node.js) with unbiased rejection sampling.
  - Replaced `Math.random()` with `crypto.getRandomValues` across `.ics` calendar event UID generation (`src/lib/calendar.ts`), roulette and tournament shuffling (`RandomPickerModal`), chained route suggestions (`src/lib/route-order.ts`), and group poll tiebreakers (`GroupPollsModal`), resolving the CodeQL *Insecure randomness* alerts.
- **Local pre-release verification (`npm run preflight`)**:
  - Added `scripts/security-check.mjs` (`npm run security:check`) and the unified `npm run preflight` check (`i18n:check`, `security:check`, `tsc --noEmit`, `eslint --quiet`, and `npm test`) aligned with GitHub CodeQL rules to catch issues before publishing releases.

## [0.4.0] - 2026-12-03

### 🗳️ Live Group Polls, Activity Feed, Trip Itineraries & Closed Venues
- **Live Group Poll «🗳️ Where are we going today?» (`GroupPollsModal`)**:
  - New collaborative group polls (2 to 8 venues, single or multiple choice) launchable from the explorer (**🗳️ Vote** with live open-poll counter), from **«🗳️ Vote on these N»** when a filter yields 2–8 group places, from **«🎲 Random Pick»**, or straight from the **Comparator**.
  - Live-updating vote bars (10s auto-refresh), leader trophy (`🏆`), **«🎲 Break tie randomly»** button on tied leaders, shareable deep-link (`/?poll=<id>`), formatted **WhatsApp** summary, and close/reopen/delete controls for the poll creator or group admins.
- **«🔔 Group Activity» Feed (`GroupActivityModal`)**:
  - Timeline accessible from the header bell button (with unread indicator dot) and user menu (when viewing groups or *All my places*) showing recent group places, comments, and polls.
  - Quick filter tabs (*All*, *Places*, *Comments*, *Polls*) with one-tap jump to the referenced venue or poll.
- **Group Social Pulse & Quick Rate Prompt on Cards (`PlaceCard`)**:
  - Group cards show how many friends want to go (`🕒`), visited (`✅`), and the group average rating (`★`) once 2+ members rate the spot while keeping private text notes private.
  - Marking an unrated place as **✅ Visited** triggers a toast with a 1-tap **«Rate now»** shortcut.
- **Share Compared Options to WhatsApp (`ComparePlacesModal`)**:
  - Added **💬 Send to WhatsApp**, **📋 Copy**, and **🗳️ Create poll** actions inside the comparator footer to share candidate venues (price, address, Google Maps link) or turn them directly into a group poll.
- **«⚠️ Permanently Closed» Status & Data Health Review**:
  - Quick toggle in each place card's `⋮` menu and *Edit place* modal to mark or reopen permanently closed venues.
  - Permanently closed places are hidden by default from the catalog, map, and *Random Pick*, with an explicit **«Show permanently closed places»** toggle inside *Filters* (`?closed=1`), plus a **Perm. closed** filter and quick **Reopen** button in `/admin` & `/group-admin > Data health`.
- **«🗓️ Trip Mode / Day-by-Day Itinerary» on Public Guides (`/guide/[slug]`) & Guide Import**:
  - Inline per-stop editor in *My lists & guides* to assign free-form trip day labels (with autocomplete for days already used in that guide) and short stop notes.
  - Added **«Day route»** links in Google Maps for 2+ mapped stops, and **«Save to my GastroMap»** to copy any public guide into your Personal Map or a group while skipping duplicates.
- **Proximity Route Sorting, Trip Checklist & Bulk Link Import (incl. `share.google`)**:
  - **«Sort by proximity»** action inside *My lists & guides* (`optimizeStopsByProximity`) reordering stops by Haversine distance globally or within each trip day.
  - Client-side **Trip checklist** stored in `localStorage` on public guides (`/guide/[slug]`) so anyone can check off visited stops without an account.
  - Full **`share.google/...`** resolution in `/new` and bulk import: extracts the venue query across redirects, enriches location details, and generates a canonical Google Maps link (`buildCanonicalGoogleMapsUrl`), paired with a new **«Paste Google Maps or share.google links»** bulk resolver inside *Import* (up to 20 links per batch).
  - Added **«New to everyone in group»** filter (`?untriedGroup=1`) in *Filters* and toggles in *🎲 Random Pick* to avoid low-rated venues (`< 5`) or limit picks to top-rated / favorites (`★ 8+`).
- **Streamlined Place Cards (Removed Phone & Website)**:
  - Removed `phone` and `website` fields across database schema, link parsers, import/export, and forms to keep venue cards focused on location, maps, plans, and reviews.
- **1v1 Tournament, Passport & Leaderboard, `.ics` Calendar, Apple Maps & List Route Buttons**:
  - New **«🥊 1v1 Bracket»** mode inside *🎲 Random Pick* (`RandomPickerModal`) to decide via quick head-to-head rounds across up to 8 filtered candidates.
  - **«📅 Add to calendar (.ics)»** modal in each card's share menu, *Random Pick* winner, and group poll options (`AddToCalendarModal` + `calendar.ts`), generating RFC 5545 `.ics` events for Apple Calendar, Google Calendar, and Outlook.
  - Prominent **WhatsApp** call-to-action right after launching a group poll, plus cross-space resolution when opening `/?poll=<id>` deep-links from any workspace.
  - New **«🧭 Passport»** tab inside *Personal Stats* (`StatsModal` + `stats.ts`) displaying conquered countries/cities and a **Group Leaderboard** (top discoverer, top explorer, toughest critic, group consensus, and member table).
  - Autocomplete and bulk link importer now also accept **Apple Maps (`maps.apple.com`)** URLs and **pasted coordinates (`40.4168, -3.7038`)**, resolving and converting them into canonical Google Maps links.
  - Added **«🗺️ Open route in Maps»** and dynamic per-day route chips inside *My lists & guides* (`ListsModal` + `buildGoogleMapsRouteUrl`).
- **Map List Filtering with Polyline, Chained Evening Plan, ETA, Nearby Spots, Waze & Trip `.ics`**:
  - Added **«🗺️ View on map»** in *My lists & guides* (plus a **«Filter by list / guide»** selector inside *Filters / Assistant*) to filter the main explorer by any list—including private ones—and draw the route polyline on Leaflet, also rendered on Public Guides (`/guide/[slug]`).
  - Added direct **Duplicate list**, **Download PDF** (now available for private lists too), and **Trip `.ics`** export (`ExportTripCalendarModal` + `generateTripIcsCalendar`, also on public guides) to export multi-day trips into a single calendar file.
  - New **«🌙 Full evening»** mode inside *🎲 Random Pick* (`RandomPickerModal` + `buildChainedPlan`) that chains 2 or 3 nearby occasions (e.g. *Tapas → Dinner → Drinks*) with leg distances, Maps route link, and WhatsApp share.
  - Always-visible walking and driving ETA estimates (`~X min 🚶 · ~Y min 🚗`) next to card distances, **«Find nearby places»** (1 km radius) in the `⋮` menu, **Open in Waze** + **Copy coordinates** inside the card share menu, and `createPortal`-rendered `⋮` and *Share* popovers to prevent clipping across cards.

## [0.3.1] - 2026-12-03

### 🗺️ Mobile Map
- **Legend & Layer Popovers Without Overlap (`MapView`)**: Raised the bottom map toolbar to `z-40` and temporarily hid the **«🔍 Search this area»** button (`z-20`) while the **Legend (`?`)** or **Layers** popover is open on mobile.

## [0.3.0] - 2026-12-02

### ✨ Mobile Polish, Quick Guide Discovery & Add from Map
- **Mobile Spacing & User Menu (`MapView`, `PlacesExplorer`, `UserHeader`)**:
  - Raised the user and space switcher dropdowns to `z-[1100]` so they are never clipped behind the mobile bottom sheet (`z-[450]`).
  - Removed the redundant mobile floating `+ Add place` FAB to keep the *Featured Places* header and first card unobstructed, keeping the fixed **Add** tab in `MobileBottomNav`.
  - Repositioned the map bottom toolbar (`bottom-7` on mobile) and **«🔍 Search this area»** (`bottom-[4.5rem]` on mobile, `top-3` on desktop) to prevent overlaps on narrow viewports, plus a clean two-line header on the mobile sheet.
  - Added a subtle right-edge fade hint on `MobileFilterBar` horizontal carousels.
- **Quick Guide (`?`) Discovery**: Added a first-visit pulse indicator (persisted in `localStorage`) and a direct **«❓ How it works»** button inside the onboarding welcome banner.
- **«➕ Add place here» from *Pin point* & Shareable Pin URL (`PlacesExplorer`, `/new`)**: Pinning a point on the map now includes a direct shortcut to `/new?lat=...&lng=...` with a confirmation banner at the top of the form; the pinned point and radius (`pinLat`, `pinLng`, `r`) also sync to the shareable URL, and the mobile bottom sheet adjusts its top offset so it never covers the *Pin on map* bar.
- **No-Repeat «🎲 Random Pick» (`RandomPickerModal`)**: Tapping *Try another* avoids repeating already shown candidates in the current session until all options are exhausted.
- **Field Shortcuts & Safe Delete (`LocationPicker`, `PlaceCard`, `DecisionAssistantModal`)**:
  - **«📍 Use my location»** shortcut in `/new` to capture GPS coordinates on the spot when standing at the venue.
  - **«Undo»** toast action when deleting a place card (instant restore from Trash).
  - **«Only my contributions»** quick filter inside *Filters* (synced in URL via `?mine=1`).
  - Subtle **«New»** badge on cards added within the last 7 days, **«Compact»** list view toggle, and **«Open in Apple Maps»** in the card share menu.
  - Visible **«GastroMap»** button on mobile in Public Guides (`/guide/[slug]`), `beforeunload` unsaved-changes guard on `/new`, and optimized SQL `COUNT(*)` queries in `stats.ts`.
  - Local **invite QR code** modal in `GroupsModal` and `/group-admin`, **QR** & one-click **PDF export** on Public Guides (`/guide/[slug]`), quick **«Clear (N)»** pill on the mobile bottom sheet, and **`/`** desktop shortcut to focus the main search bar.
- **Bug, UX & Security Fixes (`PlacesExplorer`, `/group-admin`, `/admin`, `sw.js`, `stats.ts`)**:
  - Fixed distance sorting when using *Pin point* (`customMapPoint`) without GPS, and prevented pagination reset back to page 1 when toggling favorites or statuses.
  - Fixed silent `requireJoinApproval` reset and table refresh/keying when switching groups in `/group-admin`.
  - Scoped `/group-admin` imports explicitly to the active group, wrapped per-place import writes in transactions, and surfaced batch-cap (`300`) warnings.
  - Unified **«My note»** (`PlacePersonalNotesModal`) to edit both rating and private text notes, removed default Granada bias in `LocationPicker`, added count to the *To discover* tab, updated `MobileBottomNav` icon to `menu`, localized `/p/[id]`, and switched share/copy buttons to HTTP/LAN-safe `copyText`.
  - Excluded `/api/*` and `?_rsc=` requests from Service Worker caching (`public/sw.js`), scoped `occasions` lookups by `scopeKey` in `stats.ts`, and aggregated all groups' taxonomy in `/admin`.

## [0.2.9] - 2026-11-30

### 👋 Group Onboarding, Map Area Search & Public Guides
- **Clear Group vs Personal Map Context**: Added contextual explanations in the place creation banner (`/new`), space switcher header popover, and a **dismissible onboarding welcome banner** in the explorer for first-time visitors.
- **Rich Group Invite Page (`/groups/join/[token]`)**: Displays group icon, description, current member/place counts, and how shared groups work before joining.
- **«🔍 Search this area» Map Filter**: Panning or zooming the map surfaces a floating button to filter results to the visible map bounds (with a one-tap clear action).
- **Advanced Map Tools (`MapView`)**: Added layer switcher (**Streets** and **Satellite** *Esri*), **«Pin point»** anywhere on the map to filter/sort by radius (`500 m` to `5 km`) without GPS, **«Fit all»** / **«My location»** shortcuts, color **legend**, and **Fullscreen** mode.
- **Full-Width Public Guides & Quick Edit (`/guide/[slug]`)**: Matched public guide container width (`max-w-[1720px]`) to the rest of the app and added an **«Edit list»** shortcut (`/?openLists=1`) for signed-in guide owners and admins.
- **Contextual Help & «❓ How it works» Quick Guide**: Added a `?` button in the header (and mobile menu) opening a 4-card visual guide (*Spaces*, *Deciding where to go*, *Map tools*, and *Lists & Guides*), interactive `<HelpTip />` tooltips next to *«✨ For you»*, *«Dining with friends»*, and *My lists*, clearer *My note* (private) vs *Comments* (group) tooltips, a guided empty state when a space has 0 places, and a mobile share-target tip in `/new`.
- **Scroll, Map & UI Cleanup Fixes**: Fixed blank map state after using *Pin point* (static `className` on `MapView` + stable `boundsKey`), enabled mouse-wheel scrolling in narrow desktop windows (`overflow-x-clip` and synced `scrollWheelZoom`) plus mouse drag-to-scroll on `MobileFilterBar` carousels, migrated theme/SW bootstrap script in `layout.tsx` to `next/script` (`beforeInteractive`), and removed dead inline filter panel code.

## [0.2.8] - 2026-11-28

### 🔖 Auto-Updating Smart Lists & Table Place Manager
- **Filter-Driven Auto-Updating Lists (`isAuto` + `filterCriteria`)**: When creating a list from the explorer («To list») or inside *My lists & guides*, you can optionally enable **Auto-updating** mode (e.g., *Tenerife + Tapas + #comida canaria*). Any newly added or edited place matching those rules appears automatically in the list and its public guide (`/guide/[slug]`), with seamless conversion back to manual mode preserving current stops.
- **Live Auto-List Filter Editor (`ListsModal`)**: Edit city, country, categories, tags, price brackets, and text filters with a live matching-places counter.
- **Table-Style Bulk Manager (`ListsModal`)**: Full table view with search, city/category/status filters (*All / In list / Out*), *Check/Uncheck visible* actions, and single-click batch save (`syncListPlacesAction`) to add and remove multiple places at once.

## [0.2.7] - 2026-11-27

### 📱 Mobile & Lists
- **«Save» & «To list» on Mobile (`MobileFilterBar` & `PlacesExplorer`)**: Added *To list* and *Save* filter quick pills directly in the mobile action bar (and inside the mobile *Filters* footer), plus the inline mobile save-filter form.
- **List Share Icon (`ListsModal`)**: Replaced the `chat` bubble icon with `share` on the guide sharing button.

## [0.2.6] - 2026-11-27

### 🔖 Bulk List & Guide Actions
- **Add Filtered View to a List (`PlacesExplorer` → `BulkAddToListModal`)**: New **«To list»** action next to *Share view* / *Save* (and inside mobile `+ Filters`) to add all currently filtered places (e.g., a trip destination city) into an existing list or create a new shareable public guide on the fly with instant link copy.
- **Multi-Select Picker inside `My lists` (`ListsModal`)**: Expanding any list now includes **«Add multiple places»** with live search, city filter, *Select visible*, and checkboxes to add multiple places at once while skipping duplicates (`addPlacesToListAction`).

## [0.2.5] - 2026-11-27

### 🛡️ Author Moderation
- **Choose Author When Adding a Place (`/new`)**: Superadmins and target group admins can select the author (including `👻 @usuario_eliminado`) directly when creating a new place, with server-side permission validation (`createPlaceAction`).

## [0.2.4] - 2026-11-27

### 🔒 Security
- **Static Origin Allowlist for Google Maps Resolution (`src/lib/maps.ts`)**: Replaced dynamic origin reconstruction with a closed constant origin map (`ALLOWED_GOOGLE_ORIGINS`) to eliminate SSRF taint paths and resolve CodeQL `js/request-forgery`.

## [0.2.3] - 2026-11-27

Security hardening release (resolving all CodeQL and Dependabot alerts).

### 🔒 Security & CI
- **Hardened Anti-SSRF Validation (`src/lib/maps.ts`)**: Anchored domain regexes for official Google Maps/Consent hosts and explicit URL reconstruction prior to `fetch`.
- **Single-Pass HTML Entity Decoding (`src/lib/maps.ts`)**: `decodeHtmlEntities` decodes entities in a single pass to prevent double-unescaping.
- **Strict Tile Host Matching (`public/sw.js`)**: Exact domain/subdomain matching (`.endsWith`) for `tile.openstreetmap.org` and `basemaps.cartocdn.com`.
- **Safe KML/GPX XML Extraction (`ExportImportModal.tsx`)**: Replaced `DOMParser` with a lightweight XML tag extractor without HTML reinterpretation.
- **Least-Privilege GitHub Actions Workflows**: Added `permissions: contents: read` to `docker-image-branches.yml` and `docker-image-releases.yml`.
- **Zero Vulnerabilities (`esbuild >= 0.25.0`)**: Added `overrides` for `esbuild >= 0.25.0` in `package.json`, resolving the transitive `drizzle-kit` advisory (`npm audit`: 0 vulnerabilities).

## [0.2.2] - 2026-11-27

New discovery, import, and public-sharing features, group governance improvements, and full stack upgrade to **Next.js 16 + Node.js 22**.

### ✨ New Features
- **«✨ For you (Your taste)» Sorting**: New *Sort by* option scoring places against your favorite/top-rated plans, tags, price brackets, and cities, highlighting matching unexplored spots and displaying a taste summary banner.
- **Shareable Public Place Card (`/p/[id]`) with Open Graph**: New *Public card link* option in each card's Share menu generating an HMAC-signed link (`/p/[id]?s=<token>`) with rich WhatsApp/Telegram preview metadata (Open Graph / Twitter Card) without exposing private notes, group comments, or member lists.
- **Google Takeout CSV Import & Automatic Deduplication**: CSV import strips UTF-8 BOM, supports Spanish/English accented headers (`Título`, `Nota`, `Note`, `Comentario`, `URL`, `Etiquetas`), and automatically skips duplicates in the target space by Google Maps URL key or normalized name.
- **One-Tap Copy Address**: New subtle copy button next to each place's address in `PlaceCard`.

### 🛡️ Groups, Mobile & Security
- **Transfer Ownership & Leave Group (`/group-admin > Settings`)**: Group owners can transfer ownership to another active group member and leave without deleting the group's catalog, with an optional toggle to reassign their own places and comments to **`👻 @usuario_eliminado`**.
- **Visual Badge for `👻 @usuario_eliminado`**: Cards (`PlaceCard`), comments (`PlaceCommentsThread`), and admin tables (`PlacesTableManager`) highlight ghost-account contributions with a `👻` badge and muted italic styling.
- **Mobile Admin Drawer Overflow Fix (`/admin` & `/group-admin`)**: Fixed horizontal scroll inside both mobile navigation drawer headers.
- **Anti-SSRF Tests**: Added unit checks in `tests/` covering hostname validation, private IP blocking, and manual redirect handling for Google Maps links.

### ⚙️ Platform & Dependencies
- **Dependency & Runtime Updates**: Upgraded `Node.js 22` (`Dockerfile`), `next` (`16.4.6` with Turbopack), `eslint` (`9.x`), `drizzle-orm` (`0.45.4`), `drizzle-kit` (`0.31.11`), and `zod` (`4.6.7`), resolving all high-severity advisories (`0` in production).
- **Clean Turbopack Build**: Added `turbopackIgnore` in `/api/docs/[type]` and excluded `/api` from Tailwind scanning to prevent dynamic filesystem tracing warnings in Next.js 16.

## [0.2.1] - 2026-11-26

Security hardening and author moderation release building on `v0.2.0`.

### 🔒 Security
- **Anti-SSRF Protection on Google Maps URLs**: Strict official hostname validation and blocking of private/local IPs (`127.x`, `10.x`, `172.16-31.x`, `192.168.x`, `169.254.x`, `::1`, `.local`, `.internal`) on both the initial request and every manual redirect hop (`redirect: "manual"`, max 4 hops).
- **Automatic `Secure` Cookies Behind HTTPS**: `HttpOnly` session and impersonation cookies automatically set `secure: true` behind HTTPS reverse proxies (`x-forwarded-proto: https` or `COOKIE_SECURE=true`), while preserving `http://localhost` compatibility.
- **Hardened CSP & Safe API Errors**: Added `object-src 'none'` to `Content-Security-Policy` and generic error responses without internal details in `/api/docs/[type]`.
- **Production Encryption Secret Validation**: Enforces/warns on missing `APP_SECRET` / `SESSION_SECRET` for `AES-256-GCM` Google Places API key encryption.

### 🛡️ Author Moderation & Ghost Account
- **Preserve Contributions Under a Ghost Account (`👻 @usuario_eliminado`)**: When deleting a user in `/admin > Users`, superadmins can preserve all group places and comments under a protected, non-login system account (`@usuario_eliminado`), alongside reassigning to each group owner or purging.
- **Author Reassignment on Places & Comments**: Superadmins and group admins can reassign the author (via alphabetical `SearchableSelect`, including `@usuario_eliminado`) when editing any place (`EditPlaceModal`) or comment (`PlaceCommentsThread`).

## [0.2.0] - 2026-11-26

Multi-space evolution of **GastroMap**: configurable open registration, a **private Personal Map** for every account, and **100% isolated friend groups** where each group works like its own self-contained app with independent places, categories, tags, lists, and group administrators.

### 🌍 Independent Spaces, Friend Groups & Personal Map
- **Total-Isolation Multi-Space Architecture**:
  - **🏠 My Personal Map**: Strictly private space (`group_id = NULL`) to save your own places, notes, and plans without sharing them with anyone.
  - **🍻 Isolated Friend Groups**: Any user can create unlimited friend groups (with custom name, emoji, and description) and invite friends via magic links (`/groups/join/[token]`). Each group owns an isolated catalog, its own customizable 8 default plans, scoped tags (`scope_key`), lists, and saved filters—never leaking places or member directories across groups.
  - **🌍 All my places**: Combined read view across your Personal Map and all your groups, featuring space badges on cards and a dedicated space filter.
- **Header Workspace Switcher**: Slack/Notion-style space switcher in the top header to jump in one click between any friend group, your Personal Map, or *All my places*.
- **Copy Place to Another Space (`📋 Copy to another space…`)**: Duplicate any restaurant as an independent copy into another group or your Personal Map (preserving your personal rating) without cross-linking comments across groups.
- **Automatic «Pinono» Migration**: Seamless migration moving all pre-existing `v0.1.0` users, places, occasions, tags, lists, and saved filters into the **«Pinono»** group.
- **Legacy v1 Per-Place Group Sharing Removed**: Dropped obsolete `place_group_access` and `place_user_access` tables and streamlined `getAllPlaces` down to 4 parallel batch queries.

### 🔓 Open Public Registration (`/register`) & `/admin` Toggle
- **Public Sign-Up Page (`/register`)**: Open registration with rate limiting, `callbackUrl` support for group invite links, and automatic Personal Map initialization.
- **Superadmin Registration Mode Toggle**: Instant switch in `/admin > Settings` between **Open Registration** and **Invite Only**.

### 🛡️ Per-Group Admin Panel (`/group-admin`) & Scalable 5-Section `/admin` Dashboard
- **Dedicated `/group-admin` Dashboard**: Group creators and promoted co-admins get their own group administration panel covering group analytics, places/duplicate merging, members/roles (`Creator` / `Group Admin` / `Member`), pending join-request approvals, revocable invite links, **30-day Places Trash**, **full group export**, **per-group Google Places API key**, and scoped plans/tags (collapsed by default).
- **Bulk Copy / Move Across Spaces with Duplicate Detection & Undo**: From `/admin > Places` and `/group-admin > Places` (and single-card copy), copy or **move** one or many places into another group or Personal Map choosing *Keep both* (`(copia)`), *Replace existing*, or *Skip*, with a 10-minute **Undo** action, plus a **Data health** tab to spot and fix invalid links, missing coordinates, or missing plans/cities.
- **Detect & Import Existing Venues**: When adding a place in `/new`, matches in your other spaces are surfaced so you can import basic details (name, address, city, coordinates, Maps link) while keeping each group's tags, plans, and comments independent, alongside a destination-space banner.
- **Safe User Deletion**: Deleting an account with group contributions prompts to reassign their places and comments to each group owner or purge them, blocking deletion of group owners until ownership is transferred.
- **Per-Group Google Places API, Quotas & Cache**: Groups can configure their own encrypted API key; otherwise they share the project key with configurable monthly quotas (`900/mo` global safety cap under the 1,000 free Enterprise tier, `50/mo` per group), a 30-day shared cache, and automatic OpenStreetMap fallback.
- **`v0.1.x` Backup Compatibility & Scalability**: Restoring legacy `v0.1.x` backups automatically migrates community places into a default «Grupo Principal» and ignores dropped columns; the header workspace switcher also adds a live search input when you belong to more than 5 groups.
- **Maps URL Validation & «Search on Google»**: Inline validation in `/new` and edit modals (*Remove link* / *Keep anyway*), coordinate-based Maps fallback on mobile, and a **Search on Google** action in each card's `⋮` menu.
- **Space-Scoped Personal Stats & Animated `SegmentedTabs`**: Space filter and *My groups* breakdown in `StatsModal`, compact role legend, and unified `SegmentedTabs` across all tab controls.
- **Scalable 5-Section `/admin` Restructuring**:
  - **📊 Overview** (default view): Global KPIs, Registration Mode badge, and **Top Active Groups** card with 1-click access to `/group-admin`.
  - **🍻 Groups**: Paginated, searchable, sortable directory with quick activity filters (`All`, `With places`, `Empty`), plans/tags count, inline group creation, and `Manage →` shortcut to each group's isolated `/group-admin` panel.
  - **👥 Users**: Sub-tabs for **Users** and **Platform Invites**, compact user rows with a **`🍻 N groups`** button opening the **«Groups & roles for @user»** modal (role changes, removals, adding to groups), plus a collapsible **role permissions legend** (`SUPERADMIN`, `USER`, `CREATOR`, `GROUP ADMIN`, `MEMBER`).
  - **📍 Places**: Global moderation table with searchable **Space / Group**, country, and city filters plus a dedicated sortable **Date** column.
  - **⚙️ System & Audit**: Unified sub-tabs for **General & Access**, **Demo Data**, and **Audit Log**.
- **Alphabetical Tag Merge & Sortable Admin Columns**:
  - **Tag & category merge/reassign selectors** are now sorted strictly alphabetically (`A-Z`) with place counts.
  - Clickable ascending/descending (`↑`/`↓`) sortable column headers across all admin tables.
- **Multi-Group UX & Card Refinements**:
  - **Alphabetically Sorted Searchable Selects (`SearchableSelect`)** matching trigger width across `/new`, `GroupsModal`, `/group-admin`, `/admin`, `StatsModal`, workspace switcher, and single/bulk place copy (`CopyPlaceModal` / `BulkCopyPlacesModal`).
  - **Accordion Groups Modal (`GroupsModal`)**: Collapsible group creation form, live search bar, and collapsed-by-default group cards to handle large group counts smoothly.
  - **Compact `PlaceCard` Badges & Collapsible Tags**: Context chips (group badge and dashed *To discover* badge) unified inline with categories and `#tags` via a subtle vertical divider, plus a 5-tag cap with **`+N more` / `Show less`**.
  - **Upgraded Statistics Across All 3 Tiers**: Exploration progress (*To discover* & `% visited`), collapsible *My groups* breakdown, and strict space filtering in `StatsModal`; 30-day pulse, group health shortcuts, and distributions in `/group-admin`; Google Places API usage and active/empty group counts in `/admin`.
  - **Full-Width `/docs` & `/new`**, plus unified footers across `/admin`, `/group-admin`, and the main app.

## [0.1.0] - 2026-11-25

Initial full release of **GastroMap**, a private, self-hosted web application to save, organize, discover, and decide where to eat, have tapas, or grab drinks.

### ✨ Explorer, Search & Smart Filters
- **Accent-Insensitive Universal Search**: Instantly searches across place name, city, address, description, private notes, tags, plans/occasions, comments, shared groups, and authors (matching real name, `username`, and `@username` for both place creators and commenters).
- **Command Palette (`Ctrl+K` / `⌘+K`)**: Full keyboard navigation (`↑`/`↓`, `Enter`, `Esc`) to jump directly to any place (list or map) or trigger quick actions.
- **Segmented Experience Bar with Sliding Pill**: Filter by `All`, `Favorites`, `Want to go`, `Visited`, and `To discover`, with two-way URL query sync and a **«Share view»** button.
- **Advanced Filters, Minimum Rating & «Dining with Friends»**:
  - Searchable dropdowns for countries (195+) and cities, explicit price brackets (`< 20 €`, `20-30 €`, `30-40 €`, `> 40 €`, `???`), minimum rating (`★ 7+`, `★ 8+`, `★ 9+`), 8 customizable default plans/occasions, and tags.
  - **«Dining with friends» Filter**: Pick which users you're meeting and filter places across **11 modes** (with icons and live descriptions): *Pending or untried*, *Everyone wants to go*, *Someone wants to go (untried)*, *Someone wants to go (even if visited)*, *Someone's favorite*, *Everyone's favorite*, *Someone's favorite, new for others*, *Highly rated by someone (8+)*, *Tried by some, new for others*, *Visited by everyone*, and *Added by the group*.
  - **Saved filters (`💾`)**, actionable empty state with removable chips, step-by-step **Decision Assistant**, **Indecision Mode (`🎲 Random`)**, and **Side-by-Side Comparator (`⚖️`)** for up to 3 places with multi-stop Google Maps routing.

### 🗺️ Interactive Map, Geolocation & Link Scraper
- **Leaflet Map with OpenStreetMap / PostGIS**: Dynamic spatial clustering, personal status pins, **«Near me»** distance calculation (configurable radius), instant focus release when clicking the map background, and default **«Scroll list»** mode on mobile.
- **Ultra-Fast Place Creation (`/new`) & Web Share Target**: Share links directly from Google Maps, Instagram, or TikTok; follows short redirects (`maps.app.goo.gl`, `g.co/kgs`, `share.google`), extracts coordinates, auto-suggests plans, ignores generic category descriptions (`"Bar"`, `"Restaurant"`), and detects street addresses so they are never used as the place name.
- **Optional Google Places API Enrichment**: Configurable API key in `/admin > Settings` with built-in setup guide and live test button, keeping OpenStreetMap / Nominatim as a free fallback.

### 🔖 Personal Collection, Shareable Lists & Comments
- **Per-User Private Collection**: Favorites, personal status (`Want to go` / `Visited`), dedicated private rating (`My rating`, 1 to 10), and inline-editable private notes visible only to their author.
- **Collaborative Comments**: Rich text reviews with auto-linkification, animated tabs (`All`, `Private`, `Community`), and mobile collapsible composer. Administrators can edit or delete any comment for moderation.
- **Shareable Lists & Personal Guides**: Organize places into themed collections (*“Tapas tour in Granada”*, *“Lisbon trip”*), reorder stops (`↑`/`↓`), and toggle a **read-only public link (`/guide/[slug]`)** accessible without signup featuring an interactive map, numbered stops, Open Graph metadata, and a multi-stop **«Route in Google Maps»** button.

### 👥 Private Groups, Invitations & Privacy
- **Invitation-Only Access**: Initial `/setup` wizard for the first administrator and private invitation tokens (`/invite/[token]`) with configurable expiry and early revocation.
- **Private Sharing Groups**: Create closed groups with join links (`/groups/join/[token]`), usage limits, configurable expiration, and cumulative server-side permission checks.

### 📱 Mobile Experience (PWA), Offline Mode & Micro-Interactions
- **Mobile-First Stitch Design**: Compact header, pill search bar with `List / Map` toggle, top map + overlapping *Bottom Sheet*, floating **«Add place» FAB**, fixed bottom navigation (`Explore`, `Add`, `Stats`, `Menu`), and all user modals unified as **bottom-sheets with a top drag handle and native swipe-to-close gesture**.
- **PWA with Offline Cache & Write Queue (IndexedDB)**: Installable on iOS/Android with Service Worker (`/sw.js`), idempotent offline write queue for favorites, statuses, and ratings with automatic sync on reconnect, and a **«Clear cache»** button.
- **Dark / Light Mode & Micro-Interactions**: Theme switching via the **View Transitions API**, **Plus Jakarta Sans** typography, unified **Google Material Symbols Outlined** iconography, sliding pills, animated KPI counters, and full `prefers-reduced-motion` support.

### 📊 Personal Statistics, Annual «Wrapped» & Import / Export
- **Stats Dashboard & Annual «Wrapped»**: Personal KPIs, top cities, specialties, and downloadable/shareable yearly summary card.
- **Multi-Format Import & Export**: Export to **native PDF (printable A4), JSON, CSV, GeoJSON, KML, and GPX**; import from **JSON, GeoJSON, Google Takeout, KML, GPX, and CSV** with duplicate detection, preview, and downloadable sample templates.

### 🛠️ Admin Panel (`/admin`), Audit Log & Backups
- **Dedicated `/admin` Dashboard**: Real-time global analytics, paginated places table (edit, duplicate merge, bulk delete, selective JSON backup), full user management, taxonomy manager (categories with emoji + Material Symbols picker, tags, merging, and empty cleanup), invitations, and selective demo data seeder/cleaner.
- **Log in as User (Secure Impersonation)**: **«Log in as»** button in `/admin > Users` with a sticky global **Top Alert** banner showing the active account and one-click return to your admin session.
- **Comprehensive Audit Log & Cleanup**: Full trail of critical actions (places, comments, users, invitations, groups, lists, settings, backups, and impersonations) with advanced search, readable labels, and purge buttons (`Clean > 30d`, `Clean > 90d`, `Clear all`).
- **Full JSON Backup & Restore (`/api/admin/backup`)**: One-click full database export and restore preserving the active administrator session (even across fresh installations with different UUIDs), plus a Danger Zone app reset tool.

### 🌐 Internationalization (i18n), Documentation & Versioning
- **Extensible Multi-Language System (Spanish / English)**: Over 1,000 keys synchronized across `es.json`, `en.json`, and `translations.csv` (`npm run i18n:export`, `i18n:import`, `i18n:check`) with a scalable `LanguageSelector`.
- **In-App Documentation Center (`/docs`)**: Full Markdown reader (badges, tables, links, heading anchors, syntax-labeled code blocks, and sliding-pill tabs) for *User Guide*, *Changelog*, and *README* in Spanish and English.
- **Automatic New-Version Alerts**: Background check against GitHub Releases (`/api/version`) with an animated header pill and a **«Version & Updates»** card with manual **«Check now»** button in `/admin > Settings`.

### 🛡️ Security & Architecture
- **Modern Stack & High-Performance Zero-N+1 Architecture**: Next.js 15 (App Router), TypeScript, Drizzle ORM, PostgreSQL + PostGIS (Docker), and Tailwind CSS, featuring 5 parallel `inArray` batch catalog queries, per-request deduplication (`React.cache`), atomic `UPSERT` with instant `0 ms` client sync (no full route revalidation) on personal micro-interactions, dynamic modal code-splitting (`next/dynamic`), and `React.memo` + `useDeferredValue` rendering optimizations.
- **Hardened Security & Automated Test Suite**: **Argon2id** password hashing, `HttpOnly` session cookies, in-memory rate limiting on auth endpoints, strict HTTP security headers (CSP, HSTS, X-Frame-Options), and automated tests covering units, engineering quality, backups, audit logs, impersonation, and public guides.
