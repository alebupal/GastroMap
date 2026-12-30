# Self-Hosting Deployment Guide — GastroMap

*(Versión en español: [SELF_HOSTING_ES.md](SELF_HOSTING_ES.md))*

Ready-to-use examples for deploying **GastroMap** in production with HTTPS and reliable backups.

## 1. Configure `.env` and Start

```bash
cp .env.example .env
# Generate random secrets:
openssl rand -base64 24   # -> POSTGRES_PASSWORD
openssl rand -hex 32      # -> SESSION_SECRET
# Edit .env with your real values and domains, then start:
docker compose up -d
```

> `docker-compose.yml` uses the published image (`alebupal/gastromap:latest`) and **will refuse to start if `POSTGRES_PASSWORD` or `SESSION_SECRET` are missing**. For local source builds in development, use `docker compose -f docker-compose.dev.yml up -d`.

Public registration is **disabled by default** (invite-only). You can enable it explicitly in `/admin`.

### Optional AI (`.env` or `/admin`)
AI is **disabled by default** (`AI_PROVIDER=disabled`). Configure it from `/admin → System & Audit → Artificial Intelligence` (encrypted in DB) or via `.env` (see `.env.example`):

- `AI_PROVIDER`: `disabled` | `gemini` | `claude` | `openai` | `groq` | `openrouter` | `ollama`
- `AI_MODEL`: optional (defaults to each provider's recommended model, e.g. `gemini-3.5-flash-lite`)
- `AI_API_KEY`: required except for `ollama`
- `AI_BASE_URL`: base URL for `ollama` or OpenAI-compatible endpoints (anti-SSRF validated)

### Optional Web Search When Auditing Places (Gemini Native or SearXNG)
From `/admin → System & Audit → Artificial Intelligence` you can choose how GastroMap verifies **permanent closures**, **real pricing**, and **menu details** when clicking **`Complete / Audit with AI`** in *Edit Place*:

| Mode | Supported providers | Extra Docker container? | Extra API key? | Android Local Mode |
|---|---|---|---|---|
| **Off** (default) | All | No | No | — |
| **Gemini (native)** | `gemini` only (`google_search` grounding) | **No** | **No** (uses same Gemini key) | **Yes** (with internet) |
| **SearXNG (optional)** | **All** (Ollama, Groq, OpenRouter, Claude, OpenAI, Gemini) | **Yes** (`websearch` profile) | **No** | Only via external URL |

#### Enable optional SearXNG in Docker
`docker-compose.yml` defines the `searxng` service under `profiles: ["websearch"]`: **running plain `docker compose up -d` does not download or start it** (zero overhead).

To enable it:
```bash
# Option A: start manually
docker compose --profile websearch up -d

# Option B: persist in your .env
COMPOSE_PROFILES=websearch
SEARXNG_SECRET=$(openssl rand -hex 24)
```

Then open `/admin → System & Audit → Artificial Intelligence`:
1. Under **Web search when auditing places**, choose **`SearXNG (optional)`**.
2. Keep the default internal URL **`http://searxng:8080`** (no public host ports required).
3. Click **`Test`** to confirm connectivity (`✓ SearXNG responded properly`) and save.

> **Footprint & notes:** SearXNG is very lightweight (~150–300 MB RAM, near-0% idle CPU, ~150–200 MB image, no database). It mounts [`docker/searxng/settings.yml`](docker/searxng/settings.yml) with JSON output enabled strictly for the internal Docker network. If a search engine rate-limits your server IP, adjust engines to favor DuckDuckGo/Brave/Qwant.

## 2. Reverse Proxy (HTTPS required in production)

### Caddy
```caddyfile
gastromap.example.com {
    reverse_proxy 127.0.0.1:3000
}
```
Caddy forwards `X-Forwarded-Proto: https` and manages TLS certificates automatically.

### Traefik (Docker labels)
```yaml
labels:
  - "traefik.enable=true"
  - "traefik.http.routers.gastromap.rule=Host(`gastromap.example.com`)"
  - "traefik.http.routers.gastromap.entrypoints=websecure"
  - "traefik.http.routers.gastromap.tls.certresolver=letsencrypt"
  - "traefik.http.services.gastromap.loadbalancer.server.port=3000"
```

### Nginx Proxy Manager
- **Domain Names:** `gastromap.example.com`
- **Scheme:** `http` · **Forward Hostname / IP:** Docker host IP · **Forward Port:** `3000`
- Enable **Block Common Exploits**, **Websockets Support**, and request an SSL certificate (**Force SSL**).

#### Separate domain for the landing page (optional, NPM *Advanced* tab)
If you want to serve the static landing on your root domain while blocking app routes there:

- **Pages:** `/` → `/landing`, `/docs.html` → `/landing/docs.html`, `/view` and `/view.html` → `/landing/view.html`, `/privacy` → `/landing/privacy.html`, `/terms` → `/landing/terms.html`.
- **Clean shortcuts (`301`):** `/docs`, `/readme`, `/changelog`, `/sponsors`, `/self-hosting`, `/security`, `/contributing` → `/docs.html?tab=<tab>&lang=es` (plus `/index.html` → `/`, `/sponsors.html` → `/sponsors`, `/privacy.html` → `/privacy`, `/terms.html` → `/terms`).
- **Static assets:** `/styles.css`, `/script.js`, **`/layout.js`**, `/docs.js`, `/view.js`, `/shot-*.png`, `/favicon.png`, `/og-image.{png,svg}`, `/robots.txt`, `/sitemap.xml` → `/landing/<file>`.
- **Docs API:** `location ^~ /api/docs/` with `limit_except GET OPTIONS { deny all; }`.
- **Fallback:** `location / { return 404; }`.

## 3. Backups and Restore (`pg_dump`)

Alongside JSON backups from `/admin`, schedule regular SQL dumps in production:

```bash
# Compressed backup
docker exec -t gastromap_db pg_dump -U gastromap -d gastromap | gzip > backup_$(date +%F).sql.gz

# Restore onto a clean database
gunzip -c backup_YYYY-MM-DD.sql.gz | docker exec -i gastromap_db psql -U gastromap -d gastromap
```

## 4. Healthcheck & Operations

- Health endpoint: `GET /api/health` (returns `200 OK` with `database: "connected"` or `503`).
- `docker-compose.yml` includes healthchecks for both `app` and `db`.
- **Rate limiting:** login/register throttling runs in memory per process (ideal for single-container Docker deployments). If running multiple replicas behind a load balancer, enforce rate limiting at your reverse proxy.
