#!/usr/bin/env node
/**
 * Script compartido para parchear el proyecto Capacitor Android generado
 * (usado tanto por scripts/build-aab.sh como por .github/workflows/android-apk.yml).
 *
 * Aplica:
 * - Iconos pre-generados (assets/android-res)
 * - minSdkVersion 24, compileSdkVersion/targetSdkVersion 36
 * - AndroidManifest.xml (permisos, adjustResize, ACTION_SEND y deep link gastromap://import)
 * - styles.xml (claro y oscuro)
 * - MainActivity.java (WindowInsets edge-to-edge, GastroMapStatusBar, intents externos, back, share y deep link)
 * - build.gradle (versionCode, versionName, R8 minifyEnabled/shrinkResources) + proguard-rules.pro
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const cwd = process.cwd();
const versionFile = fs.existsSync(path.join(cwd, "version.json"))
  ? path.join(cwd, "version.json")
  : path.resolve(scriptDir, "..", "version.json");
const versionJson = fs.existsSync(versionFile)
  ? JSON.parse(fs.readFileSync(versionFile, "utf8"))
  : {};

const VERSION_NAME = process.env.VERSION_NAME || String(versionJson.versionName || "0.7.1");
const VERSION_CODE = process.env.VERSION_CODE || String(versionJson.versionCode || "701");

function copyDirRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

// 1. Iconos pre-generados de GastroMap
const iconsCandidates = [
  path.join(cwd, "assets", "android-res"),
  path.resolve(scriptDir, "..", "assets", "android-res"),
];
const iconsSrc = iconsCandidates.find((p) => fs.existsSync(p));
const resDest = path.join(cwd, "android", "app", "src", "main", "res");
if (!iconsSrc) {
  console.error("[patch-android] ERROR: No se encontró assets/android-res en:", iconsCandidates);
  process.exit(1);
}
copyDirRecursive(iconsSrc, resDest);
console.log(`[patch-android] Iconos aplicados desde ${iconsSrc} en android/app/src/main/res/`);

// 2. AndroidManifest.xml
const manifestPath = path.join(cwd, "android", "app", "src", "main", "AndroidManifest.xml");
if (fs.existsSync(manifestPath)) {
  let xml = fs.readFileSync(manifestPath, "utf8");
  for (const perm of [
    "android.permission.ACCESS_COARSE_LOCATION",
    "android.permission.ACCESS_FINE_LOCATION",
    "com.google.android.gms.permission.AD_ID",
  ]) {
    if (!xml.includes(perm)) {
      xml = xml.replace(
        "<application",
        `    <uses-permission android:name="${perm}" />\n    <application`
      );
    }
  }
  if (!xml.includes("android.permission.WRITE_EXTERNAL_STORAGE")) {
    xml = xml.replace(
      "<application",
      '    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28" />\n    <application'
    );
  }
  if (!xml.includes("android:windowSoftInputMode=")) {
    xml = xml.replace(
      /android:name="\.MainActivity"/,
      'android:name=".MainActivity"\n            android:windowSoftInputMode="adjustResize"'
    );
  }
  if (!xml.includes("android.intent.action.SEND")) {
    xml = xml.replace(
      "</activity>",
      [
        "            <intent-filter>",
        '                <action android:name="android.intent.action.SEND" />',
        '                <category android:name="android.intent.category.DEFAULT" />',
        '                <data android:mimeType="text/plain" />',
        "            </intent-filter>",
        "        </activity>",
      ].join("\n")
    );
  }
  if (!xml.includes('android:scheme="gastromap"')) {
    xml = xml.replace(
      "</activity>",
      [
        "            <intent-filter>",
        '                <action android:name="android.intent.action.VIEW" />',
        '                <category android:name="android.intent.category.DEFAULT" />',
        '                <category android:name="android.intent.category.BROWSABLE" />',
        '                <data android:scheme="gastromap" android:host="import" />',
        "            </intent-filter>",
        "            <intent-filter>",
        '                <action android:name="android.intent.action.VIEW" />',
        '                <category android:name="android.intent.category.DEFAULT" />',
        '                <data android:scheme="content" android:mimeType="*/*" android:pathPattern=".*\\.gastromap" />',
        '                <data android:scheme="file" android:mimeType="*/*" android:pathPattern=".*\\.gastromap" />',
        "            </intent-filter>",
        "        </activity>",
      ].join("\n")
    );
  }
  if (!xml.includes("com.google.android.gms.ads.APPLICATION_ID")) {
    // Usar ADMOB_APP_ID si está definido; en builds OSS/CI sin clave usar el App ID de test oficial
    // para evitar que MobileAdsInitProvider cierre la app al arrancar con IllegalStateException.
    const admobAppId = (process.env.ADMOB_APP_ID || "").trim() || "ca-app-pub-3940256099942544~3347511713";
    xml = xml.replace(
      "</application>",
      `        <meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="${admobAppId}" />\n    </application>`
    );
  }
  fs.writeFileSync(manifestPath, xml, "utf8");
  console.log("[patch-android] AndroidManifest.xml parcheado.");
}

// 3. styles.xml claro y oscuro
const stylesXmlPath = path.join(resDest, "values", "styles.xml");
if (fs.existsSync(stylesXmlPath)) {
  let styles = fs.readFileSync(stylesXmlPath, "utf8");
  if (!styles.includes("android:statusBarColor")) {
    const barItems = [
      '        <item name="colorPrimary">#ea580c</item>',
      '        <item name="colorPrimaryDark">#c2410c</item>',
      '        <item name="colorAccent">#ea580c</item>',
      '        <item name="colorControlActivated">#ea580c</item>',
      '        <item name="android:alertDialogTheme">@style/Theme.AppCompat.DayNight.Dialog.Alert</item>',
      '        <item name="android:statusBarColor">#faf8ff</item>',
      '        <item name="android:navigationBarColor">#faf8ff</item>',
      '        <item name="android:windowLightStatusBar">true</item>',
      '        <item name="android:windowLightNavigationBar">true</item>',
      '        <item name="android:windowBackground">#faf8ff</item>',
      "    </style>",
    ].join("\n");
    styles = styles.replace(
      /(<style name="AppTheme\.NoActionBar"[\s\S]*?)<\/style>/,
      `$1${barItems}`
    );
    // Evitar que android:background="@drawable/splash" en AppTheme.NoActionBarLaunch se filtre a diálogos y punteros de texto
    styles = styles.replace(
      /(<style name="AppTheme\.NoActionBarLaunch"[\s\S]*?)<item name="android:background">@drawable\/splash<\/item>/,
      '$1<item name="android:windowBackground">@drawable/splash</item>'
    );
    fs.writeFileSync(stylesXmlPath, styles, "utf8");
  }
}

// 3b. Eliminar splash.png por defecto de Capacitor (icono de Capacitor) y usar el de GastroMap
if (fs.existsSync(resDest)) {
  for (const entry of fs.readdirSync(resDest, { withFileTypes: true })) {
    if (entry.isDirectory() && entry.name.startsWith("drawable")) {
      const splashPng = path.join(resDest, entry.name, "splash.png");
      if (fs.existsSync(splashPng)) {
        fs.rmSync(splashPng, { force: true });
      }
    }
  }
  const drawableDir = path.join(resDest, "drawable");
  fs.mkdirSync(drawableDir, { recursive: true });
  fs.writeFileSync(
    path.join(drawableDir, "splash.xml"),
    [
      '<?xml version="1.0" encoding="utf-8"?>',
      '<layer-list xmlns:android="http://schemas.android.com/apk/res/android">',
      '    <item android:drawable="@color/ic_launcher_background" />',
      '    <item',
      '        android:width="128dp"',
      '        android:height="128dp"',
      '        android:drawable="@mipmap/ic_launcher_foreground"',
      '        android:gravity="center" />',
      "</layer-list>",
      "",
    ].join("\n"),
    "utf8"
  );
  const valuesV31Dir = path.join(resDest, "values-v31");
  fs.mkdirSync(valuesV31Dir, { recursive: true });
  fs.writeFileSync(
    path.join(valuesV31Dir, "styles.xml"),
    [
      '<?xml version="1.0" encoding="utf-8"?>',
      "<resources>",
      '    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">',
      '        <item name="android:windowSplashScreenBackground">@color/ic_launcher_background</item>',
      '        <item name="android:windowSplashScreenAnimatedIcon">@mipmap/ic_launcher_foreground</item>',
      '        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>',
      "    </style>",
      "</resources>",
      "",
    ].join("\n"),
    "utf8"
  );
  console.log("[patch-android] Splash de Capacitor sustituido por splash nativo de GastroMap.");
}
const nightStylesDir = path.join(resDest, "values-night");
fs.mkdirSync(nightStylesDir, { recursive: true });
fs.writeFileSync(
  path.join(nightStylesDir, "styles.xml"),
  [
    '<?xml version="1.0" encoding="utf-8"?>',
    "<resources>",
    '    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">',
    '        <item name="windowActionBar">false</item>',
    '        <item name="windowNoTitle">true</item>',
    '        <item name="colorPrimary">#ea580c</item>',
    '        <item name="colorPrimaryDark">#c2410c</item>',
    '        <item name="colorAccent">#ea580c</item>',
    '        <item name="colorControlActivated">#ea580c</item>',
    '        <item name="android:alertDialogTheme">@style/Theme.AppCompat.DayNight.Dialog.Alert</item>',
    '        <item name="android:statusBarColor">#0b1120</item>',
    '        <item name="android:navigationBarColor">#0b1120</item>',
    '        <item name="android:windowLightStatusBar">false</item>',
    '        <item name="android:windowLightNavigationBar">false</item>',
    '        <item name="android:windowBackground">#0b1120</item>',
    "    </style>",
    "</resources>",
    "",
  ].join("\n"),
  "utf8"
);

// 3c. Android 15+ (API 35+): evitar statusBarColor/navigationBarColor deprecados en Play Console
const valuesV35Dir = path.join(resDest, "values-v35");
fs.mkdirSync(valuesV35Dir, { recursive: true });
fs.writeFileSync(
  path.join(valuesV35Dir, "styles.xml"),
  [
    '<?xml version="1.0" encoding="utf-8"?>',
    "<resources>",
    '    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">',
    '        <item name="windowActionBar">false</item>',
    '        <item name="windowNoTitle">true</item>',
    '        <item name="colorPrimary">#ea580c</item>',
    '        <item name="colorPrimaryDark">#c2410c</item>',
    '        <item name="colorAccent">#ea580c</item>',
    '        <item name="colorControlActivated">#ea580c</item>',
    '        <item name="android:alertDialogTheme">@style/Theme.AppCompat.DayNight.Dialog.Alert</item>',
    '        <item name="android:windowLightStatusBar">true</item>',
    '        <item name="android:windowLightNavigationBar">true</item>',
    '        <item name="android:windowBackground">#faf8ff</item>',
    "    </style>",
    "</resources>",
    "",
  ].join("\n"),
  "utf8"
);
const nightV35Dir = path.join(resDest, "values-night-v35");
fs.mkdirSync(nightV35Dir, { recursive: true });
fs.writeFileSync(
  path.join(nightV35Dir, "styles.xml"),
  [
    '<?xml version="1.0" encoding="utf-8"?>',
    "<resources>",
    '    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">',
    '        <item name="windowActionBar">false</item>',
    '        <item name="windowNoTitle">true</item>',
    '        <item name="colorPrimary">#ea580c</item>',
    '        <item name="colorPrimaryDark">#c2410c</item>',
    '        <item name="colorAccent">#ea580c</item>',
    '        <item name="colorControlActivated">#ea580c</item>',
    '        <item name="android:alertDialogTheme">@style/Theme.AppCompat.DayNight.Dialog.Alert</item>',
    '        <item name="android:windowLightStatusBar">false</item>',
    '        <item name="android:windowLightNavigationBar">false</item>',
    '        <item name="android:windowBackground">#0b1120</item>',
    "    </style>",
    "</resources>",
    "",
  ].join("\n"),
  "utf8"
);

// 4. MainActivity.java
function findMainActivity(dir) {
  if (!fs.existsSync(dir)) return null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findMainActivity(full);
      if (found) return found;
    } else if (entry.name === "MainActivity.java") {
      return full;
    }
  }
  return null;
}

const mainJavaPath = findMainActivity(path.join(cwd, "android", "app", "src", "main", "java"));
if (mainJavaPath) {
  let src = fs.readFileSync(mainJavaPath, "utf8");
  if (!src.includes("GastroMapStatusBar")) {
    src = src.replace(
      "import com.getcapacitor.BridgeActivity;",
      [
        "import android.content.Intent;",
        "import android.os.Bundle;",
        "import android.os.Handler;",
        "import android.os.Looper;",
        "import com.getcapacitor.BridgeActivity;",
      ].join("\n")
    );
    const body = `
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Garantizar que el tema activo nunca se quede en AppTheme.NoActionBarLaunch (evita fondo naranja del splash en diálogos y punteros de texto)
        setTheme(R.style.AppTheme_NoActionBar);
        super.onCreate(savedInstanceState);
        // Respetar barras de sistema y notch/cutout en Android 15/16 (edge-to-edge obligatorio en API 35+)
        // sin duplicar el inset del teclado (IME): adjustResize/WebView gestiona IME una sola vez.
        android.view.View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            androidx.core.view.ViewCompat.setOnApplyWindowInsetsListener(contentView, (v, windowInsets) -> {
                int sysMask = androidx.core.view.WindowInsetsCompat.Type.systemBars()
                    | androidx.core.view.WindowInsetsCompat.Type.displayCutout();
                androidx.core.graphics.Insets sys = windowInsets.getInsets(sysMask);
                androidx.core.graphics.Insets ime = windowInsets.getInsets(
                    androidx.core.view.WindowInsetsCompat.Type.ime()
                );
                // Cuando el teclado está abierto, no añadir también sys.bottom debajo del IME.
                int bottom = ime.bottom > 0 ? 0 : sys.bottom;
                v.setPadding(sys.left, sys.top, sys.right, bottom);
                return new androidx.core.view.WindowInsetsCompat.Builder(windowInsets)
                    .setInsets(sysMask, androidx.core.graphics.Insets.NONE)
                    .build();
            });
            androidx.core.view.ViewCompat.requestApplyInsets(contentView);
        }
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setBackgroundColor(android.graphics.Color.TRANSPARENT);
            getBridge().getWebView().addJavascriptInterface(new Object() {
                @android.webkit.JavascriptInterface
                public void setSystemBars(final String hexColor, final boolean isLight) {
                    runOnUiThread(() -> {
                        try {
                            int color = android.graphics.Color.parseColor(hexColor);
                            android.view.View cv = findViewById(android.R.id.content);
                            if (cv != null) {
                                cv.setBackgroundColor(color);
                            }
                            getWindow().getDecorView().setBackgroundColor(color);
                            if (android.os.Build.VERSION.SDK_INT < 35) {
                                getWindow().setStatusBarColor(color);
                                getWindow().setNavigationBarColor(color);
                            }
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
            getBridge().getWebView().addJavascriptInterface(new Object() {
                @android.webkit.JavascriptInterface
                public boolean saveFile(final String base64Data, final String filename, final String mimeType) {
                    if (!isTrustedWebOrigin(true)) return false;
                    try {
                        byte[] bytes = android.util.Base64.decode(base64Data, android.util.Base64.DEFAULT);
                        final String safeName = (filename == null || filename.trim().isEmpty())
                            ? "gastromap-export"
                            : filename.replaceAll("[^a-zA-Z0-9._-]", "_");
                        final String safeMime = (mimeType == null || mimeType.trim().isEmpty())
                            ? "application/octet-stream"
                            : mimeType;
                        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) {
                            android.content.ContentValues values = new android.content.ContentValues();
                            values.put(android.provider.MediaStore.Downloads.DISPLAY_NAME, safeName);
                            values.put(android.provider.MediaStore.Downloads.MIME_TYPE, safeMime);
                            values.put(android.provider.MediaStore.Downloads.RELATIVE_PATH, android.os.Environment.DIRECTORY_DOWNLOADS + "/GastroMap");
                            android.net.Uri uri = getContentResolver().insert(
                                android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                                values
                            );
                            if (uri == null) return false;
                            try (java.io.OutputStream out = getContentResolver().openOutputStream(uri)) {
                                if (out == null) return false;
                                out.write(bytes);
                                out.flush();
                            }
                            final android.net.Uri savedUri = uri;
                            final String savedMime = safeMime;
                            runOnUiThread(() -> {
                                android.widget.Toast.makeText(
                                    MainActivity.this,
                                    "Guardado en Descargas/GastroMap/" + safeName,
                                    android.widget.Toast.LENGTH_SHORT
                                ).show();
                                openDownloadedUri(savedUri, savedMime);
                            });
                            return true;
                        } else {
                            boolean hasLegacyWritePerm =
                                androidx.core.content.ContextCompat.checkSelfPermission(
                                    MainActivity.this,
                                    android.Manifest.permission.WRITE_EXTERNAL_STORAGE
                                ) == android.content.pm.PackageManager.PERMISSION_GRANTED;
                            java.io.File dir = hasLegacyWritePerm
                                ? android.os.Environment.getExternalStoragePublicDirectory(
                                    android.os.Environment.DIRECTORY_DOWNLOADS
                                )
                                : getExternalFilesDir(android.os.Environment.DIRECTORY_DOWNLOADS);
                            if (dir == null) dir = getCacheDir();
                            if (!dir.exists()) dir.mkdirs();
                            java.io.File outFile = new java.io.File(dir, safeName);
                            try (java.io.FileOutputStream fos = new java.io.FileOutputStream(outFile)) {
                                fos.write(bytes);
                                fos.flush();
                            }
                            runOnUiThread(() ->
                                android.widget.Toast.makeText(
                                    MainActivity.this,
                                    "Guardado: " + safeName,
                                    android.widget.Toast.LENGTH_LONG
                                ).show()
                            );
                            return true;
                        }
                    } catch (Exception e) {
                        runOnUiThread(() ->
                            android.widget.Toast.makeText(
                                MainActivity.this,
                                "No se pudo guardar el archivo.",
                                android.widget.Toast.LENGTH_SHORT
                            ).show()
                        );
                        return false;
                    }
                }

                @android.webkit.JavascriptInterface
                public void setAllowedServerHost(String url) {
                    if (!isTrustedWebOrigin(false)) return;
                    try {
                        String clean = url != null ? url.trim() : "";
                        String host = "";
                        if (!clean.isEmpty()) {
                            android.net.Uri parsed = android.net.Uri.parse(clean);
                            host = parsed.getHost() != null ? parsed.getHost().toLowerCase() : "";
                        }
                        getSharedPreferences("gastromap_prefs", MODE_PRIVATE)
                            .edit()
                            .putString("allowed_server_host", host)
                            .apply();
                    } catch (Exception ignored) {}
                }

                @android.webkit.JavascriptInterface
                public String consumePendingShare() {
                    if (!isTrustedWebOrigin(false)) return "";
                    String text = pendingShareText;
                    pendingShareText = null;
                    return text != null ? text : "";
                }

                @android.webkit.JavascriptInterface
                public String consumePendingDeepLink() {
                    if (!isTrustedWebOrigin(false)) return "";
                    String url = pendingDeepLinkUrl;
                    pendingDeepLinkUrl = null;
                    return url != null ? url : "";
                }
            }, "GastroMapFiles");
            getBridge().getWebView().setWebViewClient(new com.getcapacitor.BridgeWebViewClient(getBridge()) {
                @Override
                public void onPageStarted(android.webkit.WebView view, String url, android.graphics.Bitmap favicon) {
                    super.onPageStarted(view, url, favicon);
                    if (url != null) currentWebUrl = url;
                }

                @Override
                public void onPageFinished(android.webkit.WebView view, String url) {
                    super.onPageFinished(view, url);
                    if (url != null) currentWebUrl = url;
                    flushPendingIntentsToWebView();
                }

                @Override
                public boolean shouldOverrideUrlLoading(android.webkit.WebView view, android.webkit.WebResourceRequest request) {
                    android.net.Uri uri = request.getUrl();
                    String currentUrl = view != null ? view.getUrl() : null;
                    if (uri != null && request.isForMainFrame() && shouldOpenExternalIntent(uri, currentUrl)) {
                        openExternalUri(uri);
                        return true;
                    }
                    return super.shouldOverrideUrlLoading(view, request);
                }
            });
        }
        getOnBackPressedDispatcher().addCallback(this, new androidx.activity.OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                String url = currentWebUrl != null ? currentWebUrl.toLowerCase() : "";
                boolean isLocalOrigin = url.isEmpty() || url.startsWith("https://localhost") || url.startsWith("http://localhost");
                if (!isLocalOrigin && getBridge() != null && getBridge().getWebView() != null && getBridge().getWebView().canGoBack()) {
                    getBridge().getWebView().goBack();
                    return;
                }
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        });
        handleIncomingIntent(getIntent(), true);
    }

    private boolean shouldOpenExternalIntent(android.net.Uri uri, String currentUrl) {
        String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
        if ("geo".equals(scheme) || "waze".equals(scheme) || "intent".equals(scheme) || "tel".equals(scheme) || "mailto".equals(scheme)) {
            return true;
        }
        if (!"http".equals(scheme) && !"https".equals(scheme)) {
            return false;
        }
        String host = uri.getHost() != null ? uri.getHost().toLowerCase() : "";
        String path = uri.getPath() != null ? uri.getPath().toLowerCase() : "";
        if (host.equals("maps.google.com") || host.equals("maps.app.goo.gl") || host.equals("maps.apple.com") || host.equals("waze.com") || host.endsWith(".waze.com")) {
            return true;
        }
        if ((host.equals("www.google.com") || host.equals("google.com")) && path.startsWith("/maps")) {
            return true;
        }
        if (host.equals("localhost") || host.equals("127.0.0.1")) {
            return false;
        }
        try {
            String allowedHost = getSharedPreferences("gastromap_prefs", MODE_PRIVATE)
                .getString("allowed_server_host", "");
            if (allowedHost != null && !allowedHost.isEmpty() && host.equals(allowedHost)) {
                return false;
            }
        } catch (Exception ignored) {}
        if (currentUrl != null && !currentUrl.isEmpty()) {
            try {
                android.net.Uri cur = android.net.Uri.parse(currentUrl);
                String currentHost = cur.getHost() != null ? cur.getHost().toLowerCase() : "";
                if (!currentHost.isEmpty() && host.equals(currentHost)) {
                    return false;
                }
            } catch (Exception ignored) {}
        }
        return !host.isEmpty();
    }

    private void openDownloadedUri(android.net.Uri uri, String mimeType) {
        if (uri == null || mimeType == null) return;
        String m = mimeType.toLowerCase();
        boolean previewable = m.equals("application/pdf") || m.startsWith("image/") || m.equals("text/calendar");
        if (!previewable) return;
        try {
            Intent view = new Intent(Intent.ACTION_VIEW);
            view.setDataAndType(uri, mimeType);
            view.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(view);
        } catch (Exception ignored) {}
    }

    private String pendingShareText = null;
    private String pendingDeepLinkUrl = null;

    private void flushPendingIntentsToWebView() {
        if (getBridge() == null || getBridge().getWebView() == null) return;
        android.webkit.WebView webView = getBridge().getWebView();
        if (pendingShareText != null && !pendingShareText.isEmpty()) {
            String currentUrl = webView.getUrl();
            boolean isLocalApp = currentUrl == null
                || currentUrl.startsWith("https://localhost")
                || currentUrl.startsWith("http://localhost")
                || currentUrl.startsWith("capacitor://localhost");
            if (!isLocalApp && (currentUrl.startsWith("http://") || currentUrl.startsWith("https://"))) {
                try {
                    android.net.Uri u = android.net.Uri.parse(currentUrl);
                    String currentHost = u.getHost() != null ? u.getHost().toLowerCase() : "";
                    String allowedHost = getSharedPreferences("gastromap_prefs", MODE_PRIVATE)
                        .getString("allowed_server_host", "");
                    if (!allowedHost.isEmpty() && allowedHost.equalsIgnoreCase(currentHost)) {
                        String origin = u.getScheme() + "://" + u.getAuthority();
                        String target = origin + "/new?url=" + android.net.Uri.encode(pendingShareText);
                        pendingShareText = null;
                        webView.loadUrl(target);
                        return;
                    }
                } catch (Exception ignored) {}
            }
            final String jsPayload = org.json.JSONObject.quote(pendingShareText);
            String js = "window.__gastromapPendingShare=" + jsPayload + ";window.dispatchEvent(new CustomEvent('gastromap:share-received',{detail:{text:" + jsPayload + "}}));";
            webView.evaluateJavascript(js, null);
        }
        if (pendingDeepLinkUrl != null && !pendingDeepLinkUrl.isEmpty()) {
            final String jsUrl = org.json.JSONObject.quote(pendingDeepLinkUrl);
            String js = "window.__gastromapPendingDeepLink=" + jsUrl + ";window.dispatchEvent(new CustomEvent('gastromap:deep-link',{detail:{url:" + jsUrl + "}}));";
            webView.evaluateJavascript(js, null);
        }
    }

    private volatile String currentWebUrl = "";

    private boolean isTrustedWebOrigin(boolean allowServerHost) {
        try {
            String url = currentWebUrl;
            if (url == null || url.isEmpty()) return false;
            android.net.Uri u = android.net.Uri.parse(url);
            String scheme = u.getScheme() != null ? u.getScheme().toLowerCase() : "";
            String host = u.getHost() != null ? u.getHost().toLowerCase() : "";
            boolean isLocal =
                ("https".equals(scheme) || "http".equals(scheme) || "capacitor".equals(scheme))
                && "localhost".equals(host);
            if (isLocal) return true;
            if (allowServerHost && ("https".equals(scheme) || "http".equals(scheme))) {
                String allowed = getSharedPreferences("gastromap_prefs", MODE_PRIVATE)
                    .getString("allowed_server_host", "");
                return !allowed.isEmpty() && allowed.equalsIgnoreCase(host);
            }
        } catch (Exception ignored) {}
        return false;
    }

    private void openExternalUri(android.net.Uri uri) {
        try {
            Intent ext = new Intent(Intent.ACTION_VIEW, uri);
            ext.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(ext);
        } catch (Exception ignored) {}
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIncomingIntent(intent, false);
    }

    private void handleIncomingIntent(Intent intent, boolean delayed) {
        if (intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_SEND.equals(action)) {
            String sharedText = intent.getStringExtra(Intent.EXTRA_TEXT);
            if (sharedText == null || sharedText.trim().isEmpty()) return;
            pendingShareText = sharedText.trim();
            Runnable dispatch = () -> flushPendingIntentsToWebView();
            if (delayed) {
                new Handler(Looper.getMainLooper()).postDelayed(dispatch, 900);
            } else {
                runOnUiThread(dispatch);
            }
            return;
        }
        if (Intent.ACTION_VIEW.equals(action) && intent.getData() != null) {
            android.net.Uri data = intent.getData();
            String scheme = data.getScheme() != null ? data.getScheme().toLowerCase() : "";
            if ("gastromap".equals(scheme)) {
                pendingDeepLinkUrl = data.toString();
                Runnable dispatch = () -> flushPendingIntentsToWebView();
                if (delayed) {
                    new Handler(Looper.getMainLooper()).postDelayed(dispatch, 900);
                } else {
                    runOnUiThread(dispatch);
                }
            } else if ("content".equals(scheme) || "file".equals(scheme)) {
                try (java.io.InputStream is = getContentResolver().openInputStream(data)) {
                    if (is != null) {
                        java.io.ByteArrayOutputStream baos = new java.io.ByteArrayOutputStream();
                        byte[] buf = new byte[8192];
                        int n;
                        int total = 0;
                        final int MAX_BYTES = 5 * 1024 * 1024;
                        while ((n = is.read(buf)) > 0) {
                            total += n;
                            if (total > MAX_BYTES) {
                                baos.reset();
                                break;
                            }
                            baos.write(buf, 0, n);
                        }
                        if (baos.size() > 0) {
                            String jsonText = baos.toString("UTF-8").trim();
                            if (jsonText.startsWith("{")) {
                                String b64 = android.util.Base64.encodeToString(
                                    jsonText.getBytes("UTF-8"),
                                    android.util.Base64.URL_SAFE | android.util.Base64.NO_WRAP | android.util.Base64.NO_PADDING
                                );
                                pendingDeepLinkUrl = "gastromap://import-json#b64=" + b64;
                                Runnable dispatch = () -> flushPendingIntentsToWebView();
                                if (delayed) {
                                    new Handler(Looper.getMainLooper()).postDelayed(dispatch, 900);
                                } else {
                                    runOnUiThread(dispatch);
                                }
                            }
                        }
                    }
                } catch (Exception ignored) {}
            }
        }
    }
`;
    src = src.replace(/\}\s*$/, `${body}\n}\n`);
    fs.writeFileSync(mainJavaPath, src, "utf8");
    console.log("[patch-android] MainActivity.java parcheado.");
  }
}

// 5. variables.gradle
const varsPath = path.join(cwd, "android", "variables.gradle");
if (fs.existsSync(varsPath)) {
  let vars = fs.readFileSync(varsPath, "utf8");
  vars = vars.replace(/minSdkVersion\s*=\s*23/g, "minSdkVersion = 24");
  vars = vars.replace(/compileSdkVersion\s*=\s*35/g, "compileSdkVersion = 36");
  vars = vars.replace(/targetSdkVersion\s*=\s*35/g, "targetSdkVersion = 36");
  fs.writeFileSync(varsPath, vars, "utf8");
}

// 6. proguard-rules.pro & build.gradle
const proguardPath = path.join(cwd, "android", "app", "proguard-rules.pro");
if (fs.existsSync(proguardPath)) {
  let pr = fs.readFileSync(proguardPath, "utf8");
  if (!pr.includes("GastroMap — Reglas R8")) {
    pr += [
      "",
      "# GastroMap — Reglas R8 / ProGuard seguras para Capacitor, WebView bridge, AdMob y RevenueCat",
      "-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod",
      "-keepclassmembers class * {",
      "    @android.webkit.JavascriptInterface <methods>;",
      "}",
      "-keep class com.getcapacitor.** { *; }",
      "-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }",
      "-keep class com.alebupal.gastromap.MainActivity { *; }",
      "-keep class com.google.android.gms.ads.** { *; }",
      "-keep class com.revenuecat.purchases.** { *; }",
      "-keep class net.zetetic.** { *; }",
      "-dontwarn com.revenuecat.purchases.**",
      "-dontwarn com.google.android.gms.**",
      "",
    ].join("\n");
    fs.writeFileSync(proguardPath, pr, "utf8");
  }
}

const gradlePath = path.join(cwd, "android", "app", "build.gradle");
if (fs.existsSync(gradlePath)) {
  let g = fs.readFileSync(gradlePath, "utf8");
  g = g.replace(/versionCode\s+\d+/, `versionCode ${VERSION_CODE}`);
  g = g.replace(/versionName\s+"[^"]+"/, `versionName "${VERSION_NAME}"`);
  if (!g.includes("debugSymbolLevel")) {
    g = g.replace(
      /defaultConfig\s*\{/,
      "defaultConfig {\n        ndk {\n            debugSymbolLevel 'SYMBOL_TABLE'\n        }"
    );
  }
  g = g.replace(/minifyEnabled\s+false/g, "minifyEnabled true\n            shrinkResources true");
  g = g.replace(/proguard-android\.txt/g, "proguard-android-optimize.txt");
  fs.writeFileSync(gradlePath, g, "utf8");
  console.log(`[patch-android] build.gradle parcheado (v${VERSION_NAME}, code ${VERSION_CODE}).`);
}
