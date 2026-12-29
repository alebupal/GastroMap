# Política de Seguridad

*(English version: [SECURITY.md](SECURITY.md))*

## Versiones soportadas

Solo la última rama menor recibe parches de seguridad y actualizaciones de dependencias:

| Versión | Soportada |
| ------- | --------- |
| 0.9.x   | :white_check_mark: |
| < 0.9.0 | :x: |

## Reportar una vulnerabilidad

**Por favor, no informes de vulnerabilidades de seguridad mediante issues públicos, discusiones ni pull requests.**

Si descubres una vulnerabilidad en **GastroMap**, repórtala de forma privada mediante GitHub Security Advisories:

- 👉 **[Reportar una vulnerabilidad de forma privada](https://github.com/alebupal/GastroMap/security/advisories/new)**

*(Se aceptan reportes tanto en **español** como en **inglés**.)*

### Qué incluir

Para ayudarnos a investigar y resolver el problema con rapidez, incluye:

- Una descripción clara de la vulnerabilidad y su impacto potencial.
- Pasos para reproducirla, prueba de concepto o ruta/fichero afectado.
- Tu entorno de despliegue (versión de GastroMap, Docker vs. Node.js local, reverse proxy).
- Cualquier mitigación o solución sugerida, si la tienes.

### Plazos de respuesta

- **Acuse de recibo:** en un máximo de **72 horas** desde la recepción.
- **Evaluación:** en un máximo de **7 días** confirmaremos la gravedad y si el reporte es aceptado.
- **Corrección y divulgación:** para vulnerabilidades aceptadas, publicaremos una versión parcheada y un aviso coordinado en cuanto la solución esté verificada.

## Controles principales de seguridad

- **Autenticación y sesiones:** contraseñas con **Argon2id**; sesiones en base de datos con cookies `HttpOnly`, `SameSite=Lax` y flag `Secure` automático tras HTTPS (`x-forwarded-proto: https` o `COOKIE_SECURE=true`).
- **Aislamiento multi-espacio:** comprobaciones estrictas de propiedad y pertenencia a grupo en el servidor en cada Server Action.
- **Protección anti-SSRF:** la resolución de enlaces cortos de Google Maps valida hosts oficiales y bloquea IPs privadas, loopback y link-local en cada salto.
- **Compartición pública endurecida:** las fichas públicas (`/p/[id]?s=<token>`) usan tokens firmados con **HMAC-SHA256** (`timingSafeEqual`) y nunca exponen notas privadas, comentarios de grupo ni miembros.
- **Claves cifradas:** las API keys opcionales de Google Places se cifran en reposo con **AES-256-GCM**.
- **Cabeceras HTTP y rate limiting:** `Content-Security-Policy` estricta, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` y rate limiting en memoria en endpoints de autenticación e invitación.

## Recomendaciones para despliegues Self-Hosted

1. **Define siempre un `SESSION_SECRET` fuerte** (mínimo 32 bytes aleatorios) y una contraseña aleatoria para PostgreSQL en `.env`.
2. **Sirve tras HTTPS** con un reverse proxy (Caddy, Traefik, Nginx Proxy Manager) que reenvíe `X-Forwarded-Proto: https`.
3. **Mantén PostgreSQL privado:** no expongas el puerto `5432` a Internet.
4. **Registro cerrado por defecto:** el registro público permanece desactivado (solo invitación) salvo que lo habilites explícitamente en `/admin`.
5. **Mantén tu instancia actualizada:** usa la última imagen Docker / release de GitHub (`0.8.x`) para recibir parches de seguridad.
