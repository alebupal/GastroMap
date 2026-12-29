# Privacy & Outbound Connections — GastroMap

GastroMap is designed to send **no proprietary telemetry, usage analytics, or user profiles** to any author-controlled server. However, to provide maps, geocoding, update checks, and mobile monetization, certain outbound network requests occur. This document lists every one of them transparently.

## Outbound Connections Table

| Flow / Service | Data Sent | When It Happens | Recipient | Optional? | How to Disable / Avoid |
| --- | --- | --- | --- | --- | --- |
| **Map tiles** | Visible viewport coordinates (`z/x/y`), client IP | Opening or panning the map | OpenStreetMap / Carto / Esri (depending on selected layer) | No (for visual map) | Use list view or switch tile provider |
| **Geocoding (search / addresses)** | Search query or coordinates | Searching an address or autocompleting | OpenStreetMap Nominatim | Yes | Enter place name and coordinates manually |
| **Short-link resolution** | Google Maps / Apple Maps short URL | Pasting a short link to import a place | Google / Apple (with server-side anti-SSRF guard) | Yes | Paste the full link or enter details manually |
| **Google Places API** | Place name / query / `place_id` | Only when using enriched search or photos | Google Maps Platform | **Yes** (disabled without API key) | Leave the API key empty in `/admin` |
| **Update check** | `GET` request to public releases API | In `/admin` or when tapping “Check for updates” (no user data) | GitHub (`api.github.com`) | Yes | Safe to block via firewall/network |
| **Ads (free Android app only)** | Advertising IDs & consent state (UMP) | Android app only (never web/Docker) when ad-free subscription is inactive | Google AdMob | Yes | Subscribe to ad-free or use Web/Docker |
| **Subscriptions (Android app only)** | Anonymous purchase ID & entitlement state | Only when checking or purchasing ad-free removal on Android | RevenueCat / Google Play Billing | Yes | Never invoked on Web/Docker |

## Where Your Data Lives

- **Android App — Local Mode (`For me`):** places, ratings, lists, quick notes, and tags stay **exclusively on your device** (local SQLite). No account required.
- **Self-Hosted Server / Docker (`For my group`):** all data lives in **your PostgreSQL database** under your control. Personal maps and friend groups are isolated server-side.
- **Public links & shared guides:** only explicitly public fields (name, location, tags, description) are exposed. Private notes, group comments, and member lists are never leaked.

## Security & Privacy Contact

To report a vulnerability privately, see [SECURITY.md](SECURITY.md) ([Español](SECURITY_ES.md)).
