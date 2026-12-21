import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { ToastProvider } from "@/components/ui/Toast";
import { AppModeProvider } from "@/lib/app-mode";
import { ImpersonationBanner } from "@/components/layout/ImpersonationBanner";
import { I18nProvider } from "@/lib/i18n/client";
import { getLocale } from "@/lib/i18n/server";
import { getMessages, translate } from "@/lib/i18n/messages";
import { getImpersonationState } from "@/lib/auth";
import { APP_VERSION } from "@/lib/version";

const rawAppUrl =
  process.env.NEXT_PUBLIC_APP_URL ||
  process.env.APP_URL ||
  "https://demo.gastromap.duckdns.org";

function resolveMetadataBase(): URL {
  try {
    return new URL(rawAppUrl);
  } catch {
    return new URL("https://demo.gastromap.duckdns.org");
  }
}

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: "GastroMap - Gestor Gastronómico",
  description: "App privada para guardar, descubrir y decidir sitios donde comer",
  robots: {
    index: false,
    follow: false,
  },
  manifest: "/manifest.json",
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
  openGraph: {
    title: "GastroMap - Gestor Gastronómico",
    description: "App privada para guardar, descubrir y decidir sitios donde comer",
    type: "website",
    siteName: "GastroMap",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "GastroMap",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf8ff" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1120" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [locale, impersonation] = await Promise.all([
    getLocale(),
    getImpersonationState(),
  ]);
  const messages = getMessages(locale);
  const isProd = process.env.NODE_ENV === "production";
  const swUrl = `/sw.js?v=${encodeURIComponent(APP_VERSION)}`;

  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800;900&display=swap"
          rel="stylesheet"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased min-h-screen flex flex-col overflow-x-clip transition-colors duration-200">
        <Script id="gastromap-theme-sw-init" strategy="beforeInteractive">
          {`
            try {
              var saved = localStorage.getItem('gastromap_theme');
              var isDark = saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches);
              var root = document.documentElement;
              if (isDark) {
                root.classList.add('dark');
                root.classList.remove('light');
              } else {
                root.classList.remove('dark');
                root.classList.add('light');
              }
              root.style.colorScheme = isDark ? 'dark' : 'light';
              var themeColor = isDark ? '#0b1120' : '#faf8ff';
              var metas = document.querySelectorAll('meta[name="theme-color"]');
              if (metas.length > 0) {
                for (var i = 0; i < metas.length; i++) {
                  metas[i].setAttribute('content', themeColor);
                }
              } else if (document.head) {
                var meta = document.createElement('meta');
                meta.setAttribute('name', 'theme-color');
                meta.setAttribute('content', themeColor);
                document.head.appendChild(meta);
              }
            } catch (_) {}

            if ('serviceWorker' in navigator) {
              window.addEventListener('load', function() {
                ${
                  isProd
                    ? `var hadController = Boolean(navigator.serviceWorker.controller);
                var reloadingOnUpdate = false;
                navigator.serviceWorker.addEventListener('controllerchange', function() {
                  if (!hadController || reloadingOnUpdate) return;
                  reloadingOnUpdate = true;
                  window.location.reload();
                });
                navigator.serviceWorker.register('${swUrl}', { updateViaCache: 'none' }).then(function(reg) {
                  try { reg.update(); } catch (_) {}
                }).catch(function() {});`
                    : `navigator.serviceWorker.getRegistrations().then(function(regs) {
                  return Promise.all(regs.map(function(r) { return r.unregister(); }));
                }).then(function() {
                  if (!('caches' in window)) return;
                  return caches.keys().then(function(keys) {
                    return Promise.all(keys.filter(function(k) { return k.indexOf('gastromap-') === 0; }).map(function(k) { return caches.delete(k); }));
                  });
                }).catch(function() {});`
                }
              });
            }
          `}
        </Script>
        <I18nProvider locale={locale} messages={messages}>
          <ThemeProvider>
            <AppModeProvider>
              <ToastProvider>
                {impersonation && (
                  <ImpersonationBanner
                    bannerText={translate(messages, "impersonation.banner_text", {
                      user: impersonation.targetUsername
                        ? `${impersonation.targetName} (@${impersonation.targetUsername})`
                        : impersonation.targetName,
                    })}
                    stopLabel={translate(messages, "impersonation.stop_btn")}
                  />
                )}
                {children}
              </ToastProvider>
            </AppModeProvider>
          </ThemeProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
