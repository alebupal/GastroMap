#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ANDROID_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ANDROID_DIR"

ENV_FILE="$ANDROID_DIR/.env.android"
if [ ! -f "$ENV_FILE" ]; then
  echo "[-] Falta $ENV_FILE. Copia .env.android.example y rellena tus claves."
  exit 1
fi

KEYSTORE_PATH="${KEYSTORE_PATH:-/home/abueno/Proyectos/alebupal/apk-builder/keystore/gastromap-release.jks}"
KEY_ALIAS="${KEY_ALIAS:-gastromap}"
if [ ! -f "$KEYSTORE_PATH" ]; then
  echo "[-] No existe el keystore en: $KEYSTORE_PATH"
  echo "    Créalo primero con:"
  echo "    keytool -genkeypair -v -storetype PKCS12 -keystore \"$KEYSTORE_PATH\" -alias \"$KEY_ALIAS\" -keyalg RSA -keysize 2048 -validity 10000"
  exit 1
fi

if [ -z "${KEYSTORE_PASSWORD:-}" ]; then
  read -r -s -p "Contraseña del keystore ($KEYSTORE_PATH): " KEYSTORE_PASSWORD
  echo ""
fi
KEY_PASSWORD="${KEY_PASSWORD:-$KEYSTORE_PASSWORD}"

# Leer ADMOB_APP_ID y versión sin imprimir secretos
ADMOB_APP_ID="$(grep -E '^ADMOB_APP_ID=' "$ENV_FILE" | head -n1 | cut -d'=' -f2- | tr -d '"' | tr -d "'" | tr -d '\r')"
VERSION_NAME="$(node -e 'console.log(require("./version.json").versionName)')"
VERSION_CODE="$(node -e 'console.log(require("./version.json").versionCode)')"

if [ -z "$ADMOB_APP_ID" ] || [[ "$ADMOB_APP_ID" == *xxxx* ]]; then
  echo "[-] ADMOB_APP_ID no es válido en .env.android"
  exit 1
fi

echo "[*] Generando runtime-config.js y bundle web (v$VERSION_NAME / code $VERSION_CODE)..."
npm run prepare:config
npm run build

mkdir -p "$ANDROID_DIR/dist"
OUT_AAB="$ANDROID_DIR/dist/GastroMap-${VERSION_NAME}.aab"

AAB_IMAGE="gastromap-aab-builder:latest"
if ! docker image inspect "$AAB_IMAGE" >/dev/null 2>&1; then
  echo "[*] Preparando imagen Docker con Java 21 + Android SDK 35 (solo la primera vez)..."
  docker build -t "$AAB_IMAGE" -f "$SCRIPT_DIR/Dockerfile.aab" "$SCRIPT_DIR"
fi

echo "[*] Compilando AAB firmado con Docker ($AAB_IMAGE)..."
docker run --rm \
  -u 0 \
  -e HOST_UID="$(id -u)" \
  -e HOST_GID="$(id -g)" \
  -e ADMOB_APP_ID="$ADMOB_APP_ID" \
  -e VERSION_NAME="$VERSION_NAME" \
  -e VERSION_CODE="$VERSION_CODE" \
  -e KEY_ALIAS="$KEY_ALIAS" \
  -e KEYSTORE_PASSWORD="$KEYSTORE_PASSWORD" \
  -e KEY_PASSWORD="$KEY_PASSWORD" \
  -v "$ANDROID_DIR":/app \
  -v "$KEYSTORE_PATH":/keystore/release.jks:ro \
  -v "$ANDROID_DIR/dist":/out \
  -w /tmp \
  --entrypoint bash \
  "$AAB_IMAGE" -lc '
    set -euo pipefail
    WORK="/tmp/gm-aab-$$"
    mkdir -p "$WORK"
    cd "$WORK"
    cp -a /app/package.json /app/package-lock.json /app/capacitor.config.ts /app/www "$WORK/"
    npm ci --no-audit --no-fund --loglevel=error
    npx cap add android
    npx cap sync android

    # 1. Parchear AndroidManifest.xml (AdMob, AD_ID, Location, Share Target, adjustResize)
    node -e '\''
      const fs = require("fs");
      const p = "android/app/src/main/AndroidManifest.xml";
      let xml = fs.readFileSync(p, "utf8");
      const admobId = process.env.ADMOB_APP_ID;
      if (!xml.includes("com.google.android.gms.ads.APPLICATION_ID")) {
        xml = xml.replace(
          "</application>",
          `    <meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="${admobId}" />\n    </application>`
        );
      }
      for (const perm of [
        "android.permission.ACCESS_COARSE_LOCATION",
        "android.permission.ACCESS_FINE_LOCATION",
        "com.google.android.gms.permission.AD_ID",
      ]) {
        if (!xml.includes(perm)) {
          xml = xml.replace("<application", `    <uses-permission android:name="${perm}" />\n    <application`);
        }
      }
      if (!xml.includes("android:windowSoftInputMode=")) {
        xml = xml.replace(/android:name="\.MainActivity"/, `android:name=".MainActivity"\n            android:windowSoftInputMode="adjustResize"`);
      }
      if (!xml.includes("android.intent.action.SEND")) {
        xml = xml.replace(
          "</activity>",
          `            <intent-filter>\n                <action android:name="android.intent.action.SEND" />\n                <category android:name="android.intent.category.DEFAULT" />\n                <data android:mimeType="text/plain" />\n            </intent-filter>\n        </activity>`
        );
      }
      fs.writeFileSync(p, xml, "utf8");
    '\''

    # 2. Parchear styles.xml (claro) y values-night/styles.xml (oscuro)
    STYLES_XML="android/app/src/main/res/values/styles.xml"
    if [ -f "$STYLES_XML" ]; then
      BAR_ITEMS='\''    <item name="android:statusBarColor">#faf8ff<\/item>\n        <item name="android:navigationBarColor">#faf8ff<\/item>\n        <item name="android:windowLightStatusBar">true<\/item>\n        <item name="android:windowLightNavigationBar">true<\/item>\n        <item name="android:windowBackground">#faf8ff<\/item>\n    <\/style>'\''
      sed -i "/<style name=\"AppTheme\\.NoActionBar\"/,/<\/style>/ s/<\/style>/$BAR_ITEMS/" "$STYLES_XML"
    fi
    mkdir -p android/app/src/main/res/values-night
    cat << "EOF" > android/app/src/main/res/values-night/styles.xml
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
        <item name="android:statusBarColor">#0b1120</item>
        <item name="android:navigationBarColor">#0b1120</item>
        <item name="android:windowLightStatusBar">false</item>
        <item name="android:windowLightNavigationBar">false</item>
        <item name="android:windowBackground">#0b1120</item>
    </style>
</resources>
EOF

    # 3. Parchear MainActivity.java (intents externos de mapas, barra de estado dinámica, back, share)
    MAIN_JAVA="$(find android/app/src/main/java -name "MainActivity.java" | head -n 1)"
    if [ -n "$MAIN_JAVA" ]; then
      node -e '\''
        const fs = require("fs");
        const p = process.argv[1];
        let src = fs.readFileSync(p, "utf8");
        src = src.replace(
          "import com.getcapacitor.BridgeActivity;",
          "import android.content.Intent;\nimport android.os.Bundle;\nimport android.os.Handler;\nimport android.os.Looper;\nimport com.getcapacitor.BridgeActivity;"
        );
        const body = `
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Respetar barras de sistema, notch/cutout y teclado en Android 15/16 (edge-to-edge obligatorio en API 35+)
        android.view.View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            androidx.core.view.ViewCompat.setOnApplyWindowInsetsListener(contentView, (v, windowInsets) -> {
                androidx.core.graphics.Insets insets = windowInsets.getInsets(
                    androidx.core.view.WindowInsetsCompat.Type.systemBars()
                    | androidx.core.view.WindowInsetsCompat.Type.displayCutout()
                    | androidx.core.view.WindowInsetsCompat.Type.ime()
                );
                v.setPadding(insets.left, insets.top, insets.right, insets.bottom);
                return androidx.core.view.WindowInsetsCompat.CONSUMED;
            });
            androidx.core.view.ViewCompat.requestApplyInsets(contentView);
        }
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().addJavascriptInterface(new Object() {
                @android.webkit.JavascriptInterface
                public void setSystemBars(final String hexColor, final boolean isLight) {
                    runOnUiThread(() -> {
                        try {
                            int color = android.graphics.Color.parseColor(hexColor);
                            getWindow().setStatusBarColor(color);
                            getWindow().setNavigationBarColor(color);
                            androidx.core.view.WindowInsetsControllerCompat ctrl =
                                androidx.core.view.WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
                            if (ctrl != null) {
                                ctrl.setAppearanceLightStatusBars(isLight);
                                ctrl.setAppearanceLightNavigationBars(isLight);
                            }
                        } catch (Exception ignored) {}
                    });
                }
            }, "GastroMapStatusBar");
            getBridge().getWebView().setWebViewClient(new com.getcapacitor.BridgeWebViewClient(getBridge()) {
                @Override
                public boolean shouldOverrideUrlLoading(android.webkit.WebView view, android.webkit.WebResourceRequest request) {
                    android.net.Uri uri = request.getUrl();
                    if (uri != null && shouldOpenExternalIntent(uri)) {
                        openExternalUri(uri);
                        return true;
                    }
                    return super.shouldOverrideUrlLoading(view, request);
                }
            });
        }
        handleShareIntent(getIntent(), true);
    }

    private boolean shouldOpenExternalIntent(android.net.Uri uri) {
        String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
        if ("geo".equals(scheme) || "waze".equals(scheme) || "intent".equals(scheme) || "tel".equals(scheme) || "mailto".equals(scheme)) {
            return true;
        }
        String host = uri.getHost() != null ? uri.getHost().toLowerCase() : "";
        String path = uri.getPath() != null ? uri.getPath().toLowerCase() : "";
        if (host.equals("maps.google.com") || host.equals("maps.app.goo.gl") || host.equals("maps.apple.com") || host.equals("waze.com") || host.endsWith(".waze.com")) {
            return true;
        }
        return (host.equals("www.google.com") || host.equals("google.com")) && path.startsWith("/maps");
    }

    private void openExternalUri(android.net.Uri uri) {
        try {
            Intent ext = new Intent(Intent.ACTION_VIEW, uri);
            ext.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(ext);
        } catch (Exception ignored) {}
    }

    @Override
    public void onBackPressed() {
        if (getBridge() != null && getBridge().getWebView() != null && getBridge().getWebView().canGoBack()) {
            getBridge().getWebView().goBack();
            return;
        }
        super.onBackPressed();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleShareIntent(intent, false);
    }

    private void handleShareIntent(Intent intent, boolean delayed) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return;
        String sharedText = intent.getStringExtra(Intent.EXTRA_TEXT);
        if (sharedText == null || sharedText.trim().isEmpty()) return;
        final String jsPayload = org.json.JSONObject.quote(sharedText.trim());
        Runnable dispatch = () -> {
            if (getBridge() != null && getBridge().getWebView() != null) {
                String js = "window.__gastromapPendingShare=" + jsPayload + ";window.dispatchEvent(new CustomEvent(\x27gastromap:share-received\x27,{detail:{text:" + jsPayload + "}}));";
                getBridge().getWebView().evaluateJavascript(js, null);
            }
        };
        if (delayed) {
            new Handler(Looper.getMainLooper()).postDelayed(dispatch, 1500);
        } else {
            runOnUiThread(dispatch);
        }
    }
`;
        src = src.replace(/\}\s*$/, body + "\n}\n");
        fs.writeFileSync(p, src, "utf8");
      '\'' "$MAIN_JAVA"
    fi

    # 4. Aplicar iconos pre-generados de GastroMap (mipmaps + adaptive icon) sin depender de ImageMagick
    if [ -d "/app/assets/android-res" ]; then
      cp -a /app/assets/android-res/. android/app/src/main/res/
      echo "[*] Iconos de GastroMap aplicados en android/app/src/main/res/"
    elif [ -f "www/icon.png" ] && command -v convert >/dev/null 2>&1; then
      for pair in "mipmap-mdpi:48" "mipmap-hdpi:72" "mipmap-xhdpi:96" "mipmap-xxhdpi:144" "mipmap-xxxhdpi:192"; do
        dir="${pair%%:*}"; size="${pair##*:}"
        mkdir -p "android/app/src/main/res/$dir"
        convert www/icon.png -resize "${size}x${size}" "android/app/src/main/res/$dir/ic_launcher.png"
        convert www/icon.png -resize "${size}x${size}" "android/app/src/main/res/$dir/ic_launcher_round.png"
        convert www/icon.png -resize "${size}x${size}" "android/app/src/main/res/$dir/ic_launcher_foreground.png"
      done
    fi

    # 5. Subir minSdkVersion a 24 y compileSdkVersion/targetSdkVersion a 36 (requerido por Google Play)
    if [ -f "android/variables.gradle" ]; then
      sed -i "s/minSdkVersion\s*=\s*23/minSdkVersion = 24/g" android/variables.gradle
      sed -i "s/compileSdkVersion\s*=\s*35/compileSdkVersion = 36/g" android/variables.gradle
      sed -i "s/targetSdkVersion\s*=\s*35/targetSdkVersion = 36/g" android/variables.gradle
    fi

    # 6. Parchear android/app/build.gradle con versionCode, versionName, R8 (minifyEnabled) y signingConfig release
    cat << "EOF" >> android/app/proguard-rules.pro

# GastroMap — Reglas R8 / ProGuard seguras para Capacitor, WebView bridge, AdMob y RevenueCat
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keep class com.alebupal.gastromap.MainActivity { *; }
-keep class com.google.android.gms.ads.** { *; }
-keep class com.revenuecat.purchases.** { *; }
-keep class net.zetetic.** { *; }
-dontwarn com.revenuecat.purchases.**
-dontwarn com.google.android.gms.**
EOF
    node -e '\''
      const fs = require("fs");
      const p = "android/app/build.gradle";
      let g = fs.readFileSync(p, "utf8");
      g = g.replace(/versionCode\s+\d+/, `versionCode ${process.env.VERSION_CODE}`);
      g = g.replace(/versionName\s+"[^"]+"/, `versionName "${process.env.VERSION_NAME}"`);
      g = g.replace(/minifyEnabled\s+false/g, "minifyEnabled true\n            shrinkResources true");
      g = g.replace(/proguard-android\.txt/g, "proguard-android-optimize.txt");
      const signingBlock = `
    signingConfigs {
        release {
            storeFile file("/keystore/release.jks")
            storePassword System.getenv("KEYSTORE_PASSWORD")
            keyAlias System.getenv("KEY_ALIAS")
            keyPassword System.getenv("KEY_PASSWORD")
        }
    }
    buildTypes {`;
      g = g.replace(
        /buildTypes\s*\{\s*release\s*\{/,
        "buildTypes {\n        release {\n            signingConfig signingConfigs.release"
      );
      g = g.replace(/buildTypes\s*\{/, signingBlock);
      fs.writeFileSync(p, g, "utf8");
    '\''

    # 6. Compilar bundleRelease (.aab)
    cd android
    chmod +x gradlew
    ./gradlew bundleRelease --no-daemon
    cp app/build/outputs/bundle/release/app-release.aab "/out/GastroMap-${VERSION_NAME}.aab"
    chown "$HOST_UID:$HOST_GID" "/out/GastroMap-${VERSION_NAME}.aab"
  '

echo "✔ AAB firmado generado en: $OUT_AAB"
ls -lh "$OUT_AAB"
