import type { NextConfig } from "next";

function addAllowedOrigin(origins: string[], rawValue?: string) {
  const trimmed = rawValue?.trim();
  if (!trimmed) return;

  let host = trimmed;
  if (trimmed.includes("://")) {
    try {
      host = new URL(trimmed).host;
    } catch {
      /* Ignorar URLs de entorno malformadas */
      return;
    }
  } else {
    host = trimmed.replace(/\/+$/, "");
  }

  if (host && !host.includes("/") && !origins.includes(host)) {
    origins.push(host);
  }
}

const configuredOrigins = (
  process.env.SERVER_ACTION_ALLOWED_ORIGINS ||
  "demo.gastromap.duckdns.org,gastromap.duckdns.org"
)
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);

for (const rawUrlOrHost of [
  process.env.NEXT_PUBLIC_APP_URL,
  process.env.NEXT_PUBLIC_LANDING_URL,
  process.env.APP_URL,
  process.env.RENDER_EXTERNAL_HOSTNAME,
  process.env.RENDER_EXTERNAL_URL,
  process.env.ZEABUR_WEB_DOMAIN,
  process.env.ZEABUR_PUBLIC_DOMAIN,
]) {
  addAllowedOrigin(configuredOrigins, rawUrlOrHost);
}

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  turbopack: {},
  experimental: {
    serverActions: {
      allowedOrigins: configuredOrigins,
    },
  },
  outputFileTracingIncludes: {
    "/api/docs/[type]": [
      "./README.MD",
      "./README_ES.MD",
      "./CHANGELOG.MD",
      "./CHANGELOG_ES.MD",
      "./DOCUMENTACION.MD",
      "./DOCUMENTATION.MD",
    ],
    "/landing": ["./landing/**"],
    "/landing/[asset]": ["./landing/**"],
  },
  async headers() {
    const enableHsts =
      process.env.NODE_ENV === "production" &&
      (process.env.COOKIE_SECURE === "true" ||
        process.env.ENABLE_HSTS === "true" ||
        (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "").startsWith("https://"));

    const globalHeaders = [
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "geolocation=(self), camera=(), microphone=()" },
      {
        key: "Content-Security-Policy",
        value: "frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'",
      },
      {
        key: "Content-Security-Policy-Report-Only",
        value:
          "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; connect-src 'self' https:; frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'",
      },
    ];

    if (enableHsts) {
      globalHeaders.push({
        key: "Strict-Transport-Security",
        value: "max-age=31536000; includeSubDomains",
      });
    }

    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
      {
        source: "/manifest.json",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
      {
        source: "/:path*",
        headers: globalHeaders,
      },
    ];
  },
  webpack: (config, { dev }) => {
    if (dev && process.env.WATCHPACK_POLLING === "true") {
      config.watchOptions = {
        poll: 1000,
        aggregateTimeout: 300,
        ignored: ["**/node_modules/**", "**/.git/**", "**/docs/**"],
      };
    }
    return config;
  },
};

export default nextConfig;
