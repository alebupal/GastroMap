import { NextResponse } from "next/server";
import { versionService } from "@/services/versionService";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const requestedForce = searchParams.get("force") === "true";
  let force = false;
  if (requestedForce) {
    const user = await getCurrentUser();
    force = user?.role === "admin";
  }

  const versionData = await versionService.checkUpdate(force);
  return NextResponse.json(versionData, {
    headers: { "Cache-Control": "no-store" },
  });
}
