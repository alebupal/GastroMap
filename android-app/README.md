# GastroMap Android (`android-app/`)

Proyecto Capacitor aislado del servidor web/Docker de GastroMap.

> **Licencia:** Esta carpeta (`android-app/`) y las compilaciones de Google Play están sujetas a [LICENSE](./LICENSE) (*All rights reserved*), fuera de la licencia GPL-3.0 del servidor.

## Estructura
- `www/`: shell web dual (*Modo Local* sin servidor + *Modo Servidor* remoto).
- `package.json`: plugins nativos (`@capacitor-community/sqlite`, `@capacitor-community/admob`, `@revenuecat/purchases-capacitor`, `@capacitor/geolocation`).
- `.env.android.example`: plantilla de IDs de AdMob y RevenueCat (copiar a `.env.android`, nunca subir claves reales a Git).

## Compilación rápida con `apk-builder`
```bash
cd ../apk-builder
./generar-apk.sh /home/abueno/Proyectos/alebupal/GastroMap/android-app/www GastroMap com.alebupal.gastromap 0.6.0
```
