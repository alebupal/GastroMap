import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import {
  pushPreferencesSchema,
  pushSubscriptionPayloadSchema,
} from "@/lib/push-validation";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const endpoint = request.nextUrl.searchParams.get("endpoint")?.trim();
  if (!endpoint) {
    const subs = await db
      .select({ id: pushSubscriptions.id })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, user.id));
    return NextResponse.json({ count: subs.length });
  }

  const [sub] = await db
    .select({
      notifyNewPlace: pushSubscriptions.notifyNewPlace,
      notifyNewPoll: pushSubscriptions.notifyNewPoll,
    })
    .from(pushSubscriptions)
    .where(and(eq(pushSubscriptions.userId, user.id), eq(pushSubscriptions.endpoint, endpoint)))
    .limit(1);

  return NextResponse.json({
    subscribed: Boolean(sub),
    notifyNewPlace: sub?.notifyNewPlace ?? true,
    notifyNewPoll: sub?.notifyNewPoll ?? true,
  });
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON no válido" }, { status: 400 });
  }

  const parsed = pushSubscriptionPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Suscripción push inválida" },
      { status: 400 }
    );
  }

  const { endpoint, keys, notifyNewPlace, notifyNewPoll } = parsed.data;
  const userAgent = (request.headers.get("user-agent") || "").slice(0, 240) || null;

  await db
    .insert(pushSubscriptions)
    .values({
      userId: user.id,
      endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
      userAgent,
      notifyNewPlace: notifyNewPlace ?? true,
      notifyNewPoll: notifyNewPoll ?? true,
    })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: {
        userId: user.id,
        p256dh: keys.p256dh,
        auth: keys.auth,
        userAgent,
        ...(notifyNewPlace !== undefined ? { notifyNewPlace } : {}),
        ...(notifyNewPoll !== undefined ? { notifyNewPoll } : {}),
        updatedAt: new Date(),
      },
    });

  return NextResponse.json({ success: true });
}

export async function PATCH(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON no válido" }, { status: 400 });
  }

  const parsed = pushPreferencesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Datos de preferencias inválidos" }, { status: 400 });
  }

  await db
    .update(pushSubscriptions)
    .set({
      notifyNewPlace: parsed.data.notifyNewPlace,
      notifyNewPoll: parsed.data.notifyNewPoll,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(pushSubscriptions.userId, user.id),
        eq(pushSubscriptions.endpoint, parsed.data.endpoint)
      )
    );

  return NextResponse.json({ success: true });
}

export async function DELETE(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  let endpoint = request.nextUrl.searchParams.get("endpoint")?.trim() || "";
  if (!endpoint) {
    try {
      const body = (await request.json()) as { endpoint?: unknown };
      if (typeof body?.endpoint === "string") {
        endpoint = body.endpoint.trim();
      }
    } catch {
      /* sin cuerpo JSON */
    }
  }

  if (!endpoint) {
    return NextResponse.json({ error: "Falta endpoint" }, { status: 400 });
  }

  await db
    .delete(pushSubscriptions)
    .where(and(eq(pushSubscriptions.userId, user.id), eq(pushSubscriptions.endpoint, endpoint)));

  return NextResponse.json({ success: true });
}
