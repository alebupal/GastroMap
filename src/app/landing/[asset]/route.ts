import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

export const dynamic = "force-dynamic";

type LandingFilename = "index.html" | "docs.html" | "styles.css" | "script.js" | "docs.js";

const ALLOWED_ASSETS: Record<
  string,
  { filename: LandingFilename; contentType: string; isHtml?: boolean }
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
  _request: NextRequest,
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

  let content = fs.readFileSync(/*turbopackIgnore: true*/ filePath, "utf-8");
  if (entry.isHtml) {
    content = content
      .replaceAll('href="styles.css"', 'href="/landing/styles.css"')
      .replaceAll('src="script.js"', 'src="/landing/script.js"')
      .replaceAll('src="docs.js"', 'src="/landing/docs.js"')
      .replaceAll('href="index.html"', 'href="/landing"')
      .replaceAll('href="docs.html', 'href="/landing/docs.html');
  }

  return new NextResponse(content, {
    status: 200,
    headers: {
      "Content-Type": entry.contentType,
      "Cache-Control": "no-cache",
    },
  });
}
