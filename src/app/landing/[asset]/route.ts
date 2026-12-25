import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

export const dynamic = "force-dynamic";

type LandingFilename =
  | "index.html"
  | "docs.html"
  | "view.html"
  | "privacy.html"
  | "terms.html"
  | "sponsors.html"
  | "styles.css"
  | "script.js"
  | "docs.js"
  | "view.js"
  | "og-image.svg"
  | "og-image.png"
  | "favicon.png"
  | "shot-home.png"
  | "shot-home-dark.png"
  | "shot-torneo.png"
  | "shot-wrapped.png"
  | "robots.txt"
  | "sitemap.xml";

const ALLOWED_ASSETS: Record<
  string,
  { filename: LandingFilename; contentType: string; isHtml?: boolean; isBinary?: boolean }
> = {
  "index.html": {
    filename: "index.html",
    contentType: "text/html; charset=utf-8",
    isHtml: true,
  },
  "docs.html": {
    filename: "docs.html",
    contentType: "text/html; charset=utf-8",
    isHtml: true,
  },
  "view.html": {
    filename: "view.html",
    contentType: "text/html; charset=utf-8",
    isHtml: true,
  },
  view: {
    filename: "view.html",
    contentType: "text/html; charset=utf-8",
    isHtml: true,
  },
  "privacy.html": {
    filename: "privacy.html",
    contentType: "text/html; charset=utf-8",
    isHtml: true,
  },
  privacy: {
    filename: "privacy.html",
    contentType: "text/html; charset=utf-8",
    isHtml: true,
  },
  "terms.html": {
    filename: "terms.html",
    contentType: "text/html; charset=utf-8",
    isHtml: true,
  },
  terms: {
    filename: "terms.html",
    contentType: "text/html; charset=utf-8",
    isHtml: true,
  },
  "sponsors.html": {
    filename: "sponsors.html",
    contentType: "text/html; charset=utf-8",
    isHtml: true,
  },
  sponsors: {
    filename: "sponsors.html",
    contentType: "text/html; charset=utf-8",
    isHtml: true,
  },
  "styles.css": {
    filename: "styles.css",
    contentType: "text/css; charset=utf-8",
  },
  "script.js": {
    filename: "script.js",
    contentType: "application/javascript; charset=utf-8",
  },
  "docs.js": {
    filename: "docs.js",
    contentType: "application/javascript; charset=utf-8",
  },
  "view.js": {
    filename: "view.js",
    contentType: "application/javascript; charset=utf-8",
  },
  "og-image.svg": {
    filename: "og-image.svg",
    contentType: "image/svg+xml; charset=utf-8",
  },
  "og-image.png": {
    filename: "og-image.png",
    contentType: "image/png",
    isBinary: true,
  },
  "favicon.png": {
    filename: "favicon.png",
    contentType: "image/png",
    isBinary: true,
  },
  "shot-home.png": {
    filename: "shot-home.png",
    contentType: "image/png",
    isBinary: true,
  },
  "shot-home-dark.png": {
    filename: "shot-home-dark.png",
    contentType: "image/png",
    isBinary: true,
  },
  "shot-torneo.png": {
    filename: "shot-torneo.png",
    contentType: "image/png",
    isBinary: true,
  },
  "shot-wrapped.png": {
    filename: "shot-wrapped.png",
    contentType: "image/png",
    isBinary: true,
  },
  "robots.txt": {
    filename: "robots.txt",
    contentType: "text/plain; charset=utf-8",
  },
  "sitemap.xml": {
    filename: "sitemap.xml",
    contentType: "application/xml; charset=utf-8",
  },
};

function resolveLandingFile(filename: LandingFilename): string | null {
  const candidatePaths = [
    path.join(/*turbopackIgnore: true*/ process.cwd(), "landing", filename),
    path.join(/*turbopackIgnore: true*/ process.cwd(), "GastroMap", "landing", filename),
    path.join(/*turbopackIgnore: true*/ process.cwd(), "..", "landing", filename),
    path.join(/*turbopackIgnore: true*/ "/app", "landing", filename),
  ];

  for (const p of candidatePaths) {
    if (fs.existsSync(/*turbopackIgnore: true*/ p)) {
      return p;
    }
  }
  return null;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ asset: string }> }
) {
  const { asset } = await context.params;
  const entry = Object.prototype.hasOwnProperty.call(ALLOWED_ASSETS, asset)
    ? ALLOWED_ASSETS[asset]
    : null;

  if (!entry) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const filePath = resolveLandingFile(entry.filename);
  if (!filePath) {
    return NextResponse.json({ error: "Landing asset not found" }, { status: 404 });
  }

  const forwardedHost = (
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    ""
  )
    .split(":")[0]
    .trim()
    .toLowerCase();
  const landingUrl =
    process.env.LANDING_URL ||
    process.env.NEXT_PUBLIC_LANDING_URL ||
    "https://gastromap.duckdns.org";
  let landingHostname = "gastromap.duckdns.org";
  try {
    landingHostname = new URL(landingUrl).hostname.toLowerCase();
  } catch {
    /* Mantener dominio por defecto */
  }
  const isLandingHost =
    forwardedHost === landingHostname || forwardedHost === `www.${landingHostname}`;

  const responseHeaders: Record<string, string> = {
    "Content-Type": entry.contentType,
    "Cache-Control": entry.isBinary ? "public, max-age=86400" : "no-cache",
  };
  if (!isLandingHost) {
    responseHeaders["X-Robots-Tag"] = "noindex, nofollow";
  }

  if (entry.isBinary) {
    const buffer = fs.readFileSync(/*turbopackIgnore: true*/ filePath);
    return new NextResponse(buffer, {
      status: 200,
      headers: responseHeaders,
    });
  }

  let content = fs.readFileSync(/*turbopackIgnore: true*/ filePath, "utf-8");
  if (entry.isHtml) {
    if (isLandingHost) {
      content = content
        .replaceAll('href="index.html"', 'href="/"')
        .replaceAll('href="privacy.html"', 'href="/privacy"')
        .replaceAll('href="terms.html"', 'href="/terms"')
        .replaceAll('href="sponsors.html"', 'href="/sponsors"');
    } else {
      content = content
        .replaceAll('href="styles.css"', 'href="/landing/styles.css"')
        .replaceAll('src="script.js"', 'src="/landing/script.js"')
        .replaceAll('src="docs.js"', 'src="/landing/docs.js"')
        .replaceAll('src="view.js"', 'src="/landing/view.js"')
        .replaceAll('href="favicon.png"', 'href="/landing/favicon.png"')
        .replaceAll('href="og-image.png"', 'href="/landing/og-image.png"')
        .replaceAll('href="og-image.svg"', 'href="/landing/og-image.svg"')
        .replaceAll('href="index.html"', 'href="/landing"')
        .replaceAll('href="index.html#plans"', 'href="/landing#plans"')
        .replaceAll('href="docs.html', 'href="/landing/docs.html')
        .replaceAll('href="view.html"', 'href="/landing/view"')
        .replaceAll('href="privacy.html"', 'href="/landing/privacy"')
        .replaceAll('href="terms.html"', 'href="/landing/terms"')
        .replaceAll('href="sponsors.html"', 'href="/landing/sponsors"')
        .replaceAll('href="/sponsors"', 'href="/landing/sponsors"');
    }
  }

  return new NextResponse(content, {
    status: 200,
    headers: responseHeaders,
  });
}
