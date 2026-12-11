import type { NextConfig } from "next";

const configuredOrigins = (
  process.env.SERVER_ACTION_ALLOWED_ORIGINS ||
  "demo.gastromap.duckdns.org,gastromap.duckdns.org"
)
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);

for (const rawUrl of [
  process.env.NEXT_PUBLIC_APP_URL,
  process.env.NEXT_PUBLIC_LANDING_URL,
  process.env.APP_URL,
]) {
  if (!rawUrl) continue;
  try {
    const parsedHost = new URL(rawUrl).host;
    if (parsedHost && !configuredOrigins.includes(parsedHost)) {
      configuredOrigins.push(parsedHost);
    }
  } catch {
    /* Ignorar URLs de entorno malformadas */
  }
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
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "geolocation=(self), camera=(), microphone=()" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'" },
          {
            key: "Content-Security-Policy-Report-Only",
            value:
              "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; connect-src 'self' https:; frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'",
          },
        ],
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
