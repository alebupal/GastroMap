import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

export const dynamic = "force-dynamic";

function resolveCorsOrigin(request: NextRequest): string {
  const origin = request.headers.get("origin");
  const allowedOrigins = new Set<string>([
    "https://gastromap.duckdns.org",
    "https://www.gastromap.duckdns.org",
    "https://demo.gastromap.duckdns.org",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
  ]);
  for (const envUrl of [
    process.env.LANDING_URL,
    process.env.NEXT_PUBLIC_LANDING_URL,
    process.env.APP_URL,
    process.env.NEXT_PUBLIC_APP_URL,
  ]) {
    if (!envUrl) continue;
    try {
      allowedOrigins.add(new URL(envUrl).origin);
    } catch {
      /* Ignorar URLs de entorno inválidas */
    }
  }
  if (origin && allowedOrigins.has(origin)) {
    return origin;
  }
  return "https://gastromap.duckdns.org";
}

function buildDocsHeaders(request: NextRequest, cacheControl: string) {
  return {
    "Cache-Control": cacheControl,
    "Access-Control-Allow-Origin": resolveCorsOrigin(request),
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: buildDocsHeaders(request, "public, max-age=3600"),
  });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ type: string }> }
) {
  try {
    const { type } = await context.params;
    const { searchParams } = new URL(request.url);
    const lang = searchParams.get("lang") === "en" ? "en" : "es";

    let filename: string;
    if (type === "readme") {
      filename = lang === "en" ? "README.md" : "README_ES.md";
    } else if (type === "sponsors") {
      filename = lang === "en" ? "SPONSORS.md" : "SPONSORS_ES.md";
    } else if (type === "privacy") {
      filename = lang === "en" ? "PRIVACY.md" : "PRIVACY_ES.md";
    } else if (type === "security") {
      filename = lang === "en" ? "SECURITY.md" : "SECURITY_ES.md";
    } else if (type === "contributing") {
      filename = lang === "en" ? "CONTRIBUTING.md" : "CONTRIBUTING_ES.md";
    } else if (type === "self-hosting") {
      filename = lang === "en" ? "SELF_HOSTING.md" : "SELF_HOSTING_ES.md";
    } else if (type === "docs" || type === "documentation") {
      filename = lang === "en" ? "DOCUMENTATION.md" : "DOCUMENTACION.md";
    } else {
      filename = lang === "en" ? "CHANGELOG.md" : "CHANGELOG_ES.md";
    }

    const candidatePaths = [
      path.join(/*turbopackIgnore: true*/ process.cwd(), filename),
      path.join(/*turbopackIgnore: true*/ process.cwd(), "GastroMap", filename),
      path.join(/*turbopackIgnore: true*/ process.cwd(), "..", filename),
      path.join(/*turbopackIgnore: true*/ "/app", filename),
    ];

    let filePath: string | null = null;
    for (const p of candidatePaths) {
      if (fs.existsSync(/*turbopackIgnore: true*/ p)) {
        filePath = p;
        break;
      }
    }

    if (filePath) {
      const content = fs.readFileSync(/*turbopackIgnore: true*/ filePath, "utf-8");
      return NextResponse.json(
        { filename, content },
        { headers: buildDocsHeaders(request, "no-store") }
      );
    }

    return NextResponse.json(
      { error: `Archivo local ${filename} no encontrado` },
      { status: 404, headers: buildDocsHeaders(request, "no-store") }
    );
  } catch {
    return NextResponse.json(
      { error: "Error al leer la documentación" },
      { status: 500, headers: buildDocsHeaders(request, "no-store") }
    );
  }
}
