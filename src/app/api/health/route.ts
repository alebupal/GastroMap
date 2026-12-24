import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";

export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET() {
  try {
    // Verificamos conectividad básica con la base de datos sin exponer versiones internas
    await db.execute(sql`SELECT 1`);

    return NextResponse.json(
      {
        app: "gastromap",
        status: "ok",
        timestamp: new Date().toISOString(),
        database: "connected",
      },
      { headers: CORS_HEADERS }
    );
  } catch {
    return NextResponse.json(
      {
        status: "error",
        timestamp: new Date().toISOString(),
        database: "disconnected",
      },
      { status: 503, headers: CORS_HEADERS }
    );
  }
}
