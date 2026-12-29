# Privacidad y conexiones salientes — GastroMap

GastroMap está diseñado para **no enviar telemetría propia, analítica de uso ni perfiles de usuario** a ningún servidor del autor. Sin embargo, para ofrecer mapas, geocodificación, comprobación de actualizaciones o monetización en la app móvil, existen determinadas conexiones salientes que documentamos con total transparencia.

## Tabla de conexiones salientes

| Flujo / Servicio | Qué datos salen | Cuándo ocurre | Destinatario | ¿Opcional? | Cómo desactivarlo / evitarlo |
| --- | --- | --- | --- | --- | --- |
| **Teselas de mapa** | Coordenadas del recorte visible (`z/x/y`), IP del cliente | Al abrir o mover el mapa | OpenStreetMap / Carto / Esri (según capa elegida) | No (para ver mapa visual) | Usa la vista de lista o cambia de proveedor de teselas si lo necesitas |
| **Geocodificación (búsqueda/direcciones)** | Texto de búsqueda o coordenadas | Al buscar una dirección o autocompletar | OpenStreetMap Nominatim | Sí | Introduce nombre y coordenadas manualmente |
| **Resolución de enlaces cortos** | URL del enlace de Google Maps / Apple Maps | Al pegar un enlace corto para importar un sitio | Google / Apple (con protección anti-SSRF en servidor) | Sí | Introduce el enlace completo o los datos manualmente |
| **Google Places API** | Nombre / consulta / `place_id` | Solo al usar búsqueda enriquecida o fotos | Google Maps Platform | **Sí** (desactivado si no hay API key) | No configures ninguna API key en `/admin` |
| **Comprobación de actualizaciones** | Petición `GET` a la API pública de releases | En `/admin` o al pulsar «Buscar actualización» (sin datos de usuarios) | GitHub (`api.github.com`) | Sí | No afecta al funcionamiento si se bloquea en firewall/red |
| **Anuncios (solo App Android gratuita)** | Identificadores publicitarios y estado de consentimiento (UMP) | Solo en la app Android (nunca en web/Docker) si no hay suscripción sin anuncios | Google AdMob | Sí | Activar la suscripción sin anuncios o usar la versión Web/Docker |
| **Suscripciones (solo App Android)** | ID anónimo de compra y estado de suscripción | Solo al consultar o adquirir la eliminación de anuncios en Android | RevenueCat / Google Play Billing | Sí | No se invoca en la versión Web/Docker |

## Dónde viven tus datos

- **App Android — Modo Local (`Para mí`):** los sitios, valoraciones, listas, apuntes rápidos y notas se guardan **exclusivamente en tu dispositivo** (SQLite local). No hace falta crear cuenta.
- **Servidor propio / Docker (`Para mi grupo`):** todos los datos residen en **tu base de datos PostgreSQL** bajo tu control. Los grupos y mapas personales están aislados a nivel de servidor.
- **Enlaces públicos y guías compartidas:** solo se exponen los campos explícitamente públicos de un sitio o lista (nombre, ubicación, etiquetas, descripción). Nunca se comparten notas privadas, comentarios de grupo ni listas de miembros.

## Contacto de seguridad y privacidad

Para reportar una vulnerabilidad de forma privada, consulta [SECURITY_ES.md](SECURITY_ES.md) ([English](SECURITY.md)).
