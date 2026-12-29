# Contribuir a GastroMap

¡Gracias por tu interés en mejorar **GastroMap**! *(English version: [CONTRIBUTING.md](CONTRIBUTING.md))*

## Licencias por carpeta

Antes de enviar un Pull Request, ten en cuenta qué licencia aplica a cada parte del repositorio:

| Carpeta / Componente | Licencia | Notas |
| --- | --- | --- |
| `src/`, `landing/`, `Dockerfile`, `docker-compose*.yml`, `scripts/` | **GPL-3.0-or-later** | Código libre: servidor self-hosted, web/PWA y landing |
| `android-app/` | **All rights reserved** (`UNLICENSED`) | Aplicación móvil oficial (Google Play / APK oficial); no redistribuir sin permiso |

Las contribuciones al código web/servidor se aceptan bajo **GPL-3.0-or-later**. Si tu cambio afecta a contratos de Server Actions, validaciones o modales compartidos, indica en el PR si requiere sincronización con `android-app/` (**paridad dual**).

## Flujo de desarrollo

1. Instala dependencias:
   ```bash
   npm ci
   npm --prefix android-app ci
   ```
2. Arranca la base de datos de desarrollo:
   ```bash
   npm run dev
   ```
3. Antes de abrir un PR, ejecuta el preflight completo:
   ```bash
   npm run preflight
   ```
   Esto comprueba:
   - Sincronización de versión (`version:check`).
   - Traducciones completas en `es.json`, `en.json` y `translations.csv` (`i18n:check`).
   - Reglas estáticas de seguridad (`security:check`).
   - Comprobación de tipos TypeScript (web y Android).
   - ESLint (`--quiet`) y suite de tests (`npm test`).

## Idiomas (i18n)

Todo texto visible nuevo debe añadirse en `src/locales/es.json` y `src/locales/en.json`, y exportarse a `translations.csv` ejecutando:

```bash
npm run i18n:export
```

## Reportar errores o proponer mejoras

- Usa las plantillas de Issues en `.github/ISSUE_TEMPLATE/`.
- Para vulnerabilidades de seguridad, **no abras un issue público**: sigue [SECURITY_ES.md](SECURITY_ES.md).
- Revisa las etiquetas `good first issue`, `help wanted` y `self-hosting` si quieres empezar con algo acotado.
