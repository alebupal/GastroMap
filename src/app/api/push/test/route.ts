import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { dispatchPushToSubscriptions } from "@/lib/push";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  let endpointFilter: string | null = null;
  try {
    const body = (await request.json()) as { endpoint?: unknown };
    if (typeof body?.endpoint === "string" && body.endpoint.trim()) {
      endpointFilter = body.endpoint.trim();
    }
  } catch {
    /* opcional */
  }

  const subs = await db
    .select({
      id: pushSubscriptions.id,
      endpoint: pushSubscriptions.endpoint,
      p256dh: pushSubscriptions.p256dh,
      auth: pushSubscriptions.auth,
    })
    .from(pushSubscriptions)
    .where(
      endpointFilter
        ? and(eq(pushSubscriptions.userId, user.id), eq(pushSubscriptions.endpoint, endpointFilter))
        : eq(pushSubscriptions.userId, user.id)
    );

  if (subs.length === 0) {
    return NextResponse.json(
      { error: "No hay suscripciones push activas para este dispositivo." },
      { status: 404 }
    );
  }

  const res = await dispatchPushToSubscriptions(subs, {
    title: "GastroMap",
    body: "¡Notificaciones activas! Así recibirás avisos de nuevos sitios y encuestas.",
    url: "/",
    tag: "gastromap-test-push",
  });

  return NextResponse.json({ success: true, ...res });
}
