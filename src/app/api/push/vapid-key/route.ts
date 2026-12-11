import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getOrCreateVapidConfig } from "@/lib/push";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const vapid = await getOrCreateVapidConfig();
  return NextResponse.json(
    { publicKey: vapid.publicKey },
    { headers: { "Cache-Control": "no-store" } }
  );
}
