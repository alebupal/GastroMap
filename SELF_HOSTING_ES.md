# Guía de despliegue Self-Hosted — GastroMap

*(English version: [SELF_HOSTING.md](SELF_HOSTING.md))*

Esta guía recoge ejemplos listos para usar al desplegar **GastroMap** en producción con HTTPS y copias de seguridad fiables.

## 1. Preparar `.env` y arrancar

```bash
cp .env.example .env
# Genera secretos aleatorios:
openssl rand -base64 24   # -> POSTGRES_PASSWORD
openssl rand -hex 32      # -> SESSION_SECRET
# Edita .env con tus valores y dominios reales, luego arranca:
docker compose up -d
```

> `docker-compose.yml` usa la imagen publicada (`alebupal/gastromap:latest`) y **fallará si faltan `POSTGRES_PASSWORD` o `SESSION_SECRET`**. Para compilar localmente en desarrollo usa `docker compose -f docker-compose.dev.yml up -d`.

El registro público queda **desactivado por defecto** (solo invitación). Si quieres abrirlo, hazlo explícitamente en `/admin`.

### Inteligencia Artificial opcional (`.env` o `/admin`)
La IA está **desactivada por defecto** (`AI_PROVIDER=disabled`). Puedes configurarla desde `/admin → Sistema y Auditoría → Inteligencia Artificial` (se guarda cifrada en BD) o mediante variables en `.env` (ver `.env.example`):

- `AI_PROVIDER`: `disabled` | `gemini` | `claude` | `openai` | `groq` | `openrouter` | `ollama`
- `AI_MODEL`: opcional (por defecto usa el modelo recomendado de cada proveedor, p. ej. `gemini-3.5-flash-lite`)
- `AI_API_KEY`: obligatoria salvo en `ollama`
- `AI_BASE_URL`: URL base para `ollama` o endpoints compatibles OpenAI (con validación anti-SSRF)

### Búsqueda web opcional al auditar sitios (Gemini nativo o SearXNG)
Desde `/admin → Sistema y Auditoría → Inteligencia Artificial` puedes elegir cómo verifica GastroMap si un local ha **cerrado permanentemente**, su **rango de precio real** y su **carta** al pulsar **`Completar / Auditar con IA`** en *Editar sitio*:

| Modo | Proveedores compatibles | ¿Requiere Docker extra? | ¿Requiere otra API key? | Funciona en Android Local |
|---|---|---|---|---|
| **Desactivada** (por defecto) | Todos | No | No | — |
| **Gemini (nativo)** | Solo `gemini` (`google_search` grounding) | **No** | **No** (misma clave de Gemini) | **Sí** (con internet) |
| **SearXNG (opcional)** | **Todos** (Ollama, Groq, OpenRouter, Claude, OpenAI, Gemini) | **Sí** (perfil `websearch`) | **No** | Solo si apuntas a una URL externa |

#### Activar SearXNG opcional en Docker
`docker-compose.yml` incluye el servicio `searxng` bajo `profiles: ["websearch"]`: **con `docker compose up -d` normal no se descarga ni arranca** (0 consumo).

Para activarlo:
```bash
# Opción A: arrancarlo manualmente
docker compose --profile websearch up -d

# Opción B: dejarlo activo en tu .env
COMPOSE_PROFILES=websearch
SEARXNG_SECRET=$(openssl rand -hex 24)
```

Después entra en `/admin → Sistema y Auditoría → Inteligencia Artificial`:
1. En **Búsqueda web al auditar sitios**, elige **`SearXNG (opcional)`**.
2. Deja la URL interna por defecto **`http://searxng:8080`** (no necesita abrir puertos públicos al host).
3. Pulsa **`Probar`** para confirmar que responde (`✓ SearXNG responde correctamente`) y guarda.

> **Consumo y notas:** SearXNG es muy ligero (~150–300 MB de RAM, ~0 % CPU en reposo y ~150–200 MB de imagen, sin base de datos). Usa el archivo [`docker/searxng/settings.yml`](docker/searxng/settings.yml) con salida JSON habilitada solo para la red interna de Docker. Si ves errores o bloqueos de motores concretos, revisa esa configuración o prioriza DuckDuckGo/Brave/Qwant.

## 2. Reverse proxy (HTTPS obligatorio en producción)

### Caddy
```caddyfile
gastromap.example.com {
    reverse_proxy 127.0.0.1:3000
}
```
Caddy reenvía automáticamente `X-Forwarded-Proto: https` y gestiona certificados TLS.

### Traefik (etiquetas Docker)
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
- **Scheme:** `http` · **Forward Hostname / IP:** IP del host Docker · **Forward Port:** `3000`
- Activa **Block Common Exploits**, **Websockets Support** y solicita un certificado SSL (**Force SSL**).

#### Dominio separado para la landing (opcional, pestaña *Advanced* en NPM)
Si quieres servir la landing estática en tu dominio principal y bloquear el resto de rutas de la app en ese dominio:

- **Páginas:** `/` → `/landing`, `/docs.html` → `/landing/docs.html`, `/view` y `/view.html` → `/landing/view.html`, `/privacy` → `/landing/privacy.html`, `/terms` → `/landing/terms.html`.
- **Atajos limpios (`301`):** `/docs`, `/readme`, `/changelog`, `/sponsors`, `/self-hosting`, `/security`, `/contributing` → `/docs.html?tab=<pestaña>&lang=es` (y `/index.html` → `/`, `/sponsors.html` → `/sponsors`, `/privacy.html` → `/privacy`, `/terms.html` → `/terms`).
- **Assets estáticos:** `/styles.css`, `/script.js`, **`/layout.js`**, `/docs.js`, `/view.js`, `/shot-*.png`, `/favicon.png`, `/og-image.{png,svg}`, `/robots.txt`, `/sitemap.xml` → `/landing/<archivo>`.
- **API de documentación:** `location ^~ /api/docs/` con `limit_except GET OPTIONS { deny all; }`.
- **Resto de rutas:** `location / { return 404; }`.

## 3. Copias de seguridad y restauración (`pg_dump`)

Además de los backups JSON desde `/admin`, en producción conviene programar copias SQL con `pg_dump`:

```bash
# Backup comprimido
docker exec -t gastromap_db pg_dump -U gastromap -d gastromap | gzip > backup_$(date +%F).sql.gz

# Restauración sobre una base de datos limpia
gunzip -c backup_YYYY-MM-DD.sql.gz | docker exec -i gastromap_db psql -U gastromap -d gastromap
```

## 4. Healthcheck y operación

- Endpoint de salud: `GET /api/health` (devuelve `200 OK` con `database: "connected"` o `503`).
- `docker-compose.yml` ya incluye un `healthcheck` para `app` y `db`.
- **Rate limiting:** el límite de intentos de login/registro se gestiona en memoria por proceso (adecuado para una instancia única en Docker). Si despliegas varias réplicas detrás de un balanceador, añade rate limiting en tu reverse proxy (Caddy/Traefik/Nginx).
