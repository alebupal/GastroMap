import {
  generateVAPIDKeys,
  sendNotification,
  setVapidDetails,
} from "web-push";
import { eq, inArray, and, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  appSettings,
  pushSubscriptions,
  sharingGroups,
  sharingGroupMembers,
} from "@/db/schema";
import type { PushNotificationPayload } from "./push-validation";

const SETTING_VAPID_PUBLIC = "vapid_public_key";
const SETTING_VAPID_PRIVATE = "vapid_private_key";

export interface VapidConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
}

let cachedVapid: VapidConfig | null = null;

function resolveVapidSubject(): string {
  const configured = process.env.VAPID_SUBJECT?.trim();
  if (configured && (configured.startsWith("mailto:") || configured.startsWith("https://"))) {
    return configured;
  }
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || process.env.APP_URL?.trim();
  if (appUrl && appUrl.startsWith("https://")) {
    return appUrl;
  }
  return "mailto:noreply@gastromap.local";
}

/**
 * Obtiene las claves VAPID desde .env o las genera y persiste automáticamente en app_settings (0 €).
 */
export async function getOrCreateVapidConfig(): Promise<VapidConfig> {
  const envPublic = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = resolveVapidSubject();

  if (envPublic && envPrivate) {
    return { publicKey: envPublic, privateKey: envPrivate, subject };
  }

  if (cachedVapid) {
    return cachedVapid;
  }

  const rows = await db
    .select()
    .from(appSettings)
    .where(inArray(appSettings.key, [SETTING_VAPID_PUBLIC, SETTING_VAPID_PRIVATE]));

  const map = new Map(rows.map((r) => [r.key, r.value]));
  const dbPublic = map.get(SETTING_VAPID_PUBLIC);
  const dbPrivate = map.get(SETTING_VAPID_PRIVATE);

  if (dbPublic && dbPrivate) {
    cachedVapid = { publicKey: dbPublic, privateKey: dbPrivate, subject };
    return cachedVapid;
  }

  const generated = generateVAPIDKeys();
  await db
    .insert(appSettings)
    .values([
      { key: SETTING_VAPID_PUBLIC, value: generated.publicKey },
      { key: SETTING_VAPID_PRIVATE, value: generated.privateKey },
    ])
    .onConflictDoNothing();

  const persisted = await db
    .select()
    .from(appSettings)
    .where(inArray(appSettings.key, [SETTING_VAPID_PUBLIC, SETTING_VAPID_PRIVATE]));
  const persistedMap = new Map(persisted.map((r) => [r.key, r.value]));

  cachedVapid = {
    publicKey: persistedMap.get(SETTING_VAPID_PUBLIC) || generated.publicKey,
    privateKey: persistedMap.get(SETTING_VAPID_PRIVATE) || generated.privateKey,
    subject,
  };
  return cachedVapid;
}

/**
 * Envía una notificación Web Push a una lista de suscripciones y limpia las expiradas (404/410).
 */
export async function dispatchPushToSubscriptions(
  subscriptions: Array<{ id: string; endpoint: string; p256dh: string; auth: string }>,
  payload: PushNotificationPayload
): Promise<{ sent: number; removed: number }> {
  if (subscriptions.length === 0) return { sent: 0, removed: 0 };

  const vapid = await getOrCreateVapidConfig();
  setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

  const bodyJson = JSON.stringify(payload);
  const expiredIds: string[] = [];
  let sent = 0;

  await Promise.allSettled(
    subscriptions.map(async (sub) => {
      try {
        await sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          bodyJson,
          { TTL: 60 * 60 * 12 }
        );
        sent += 1;
      } catch (err: unknown) {
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          expiredIds.push(sub.id);
        }
      }
    })
  );

  if (expiredIds.length > 0) {
    await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, expiredIds));
  }

  return { sent, removed: expiredIds.length };
}

/**
 * Notifica por Web Push a los miembros de un grupo (excluyendo al autor de la acción).
 */
export async function sendPushNotificationToGroup(params: {
  groupId: string;
  excludeUserId: string;
  eventType: "new_place" | "new_poll";
  title: string;
  body: string;
  url: string;
  tag?: string;
}): Promise<void> {
  try {
    const [group] = await db
      .select({ ownerUserId: sharingGroups.ownerUserId })
      .from(sharingGroups)
      .where(eq(sharingGroups.id, params.groupId))
      .limit(1);

    if (!group) return;

    const memberRows = await db
      .select({ userId: sharingGroupMembers.userId })
      .from(sharingGroupMembers)
      .where(eq(sharingGroupMembers.groupId, params.groupId));

    const targetUserIds = new Set<string>([
      group.ownerUserId,
      ...memberRows.map((m) => m.userId),
    ]);
    targetUserIds.delete(params.excludeUserId);

    if (targetUserIds.size === 0) return;

    const prefCondition =
      params.eventType === "new_place"
        ? eq(pushSubscriptions.notifyNewPlace, true)
        : eq(pushSubscriptions.notifyNewPoll, true);

    const subs = await db
      .select({
        id: pushSubscriptions.id,
        endpoint: pushSubscriptions.endpoint,
        p256dh: pushSubscriptions.p256dh,
        auth: pushSubscriptions.auth,
      })
      .from(pushSubscriptions)
      .where(
        and(
          inArray(pushSubscriptions.userId, Array.from(targetUserIds)),
          ne(pushSubscriptions.userId, params.excludeUserId),
          prefCondition
        )
      );

    await dispatchPushToSubscriptions(subs, {
      title: params.title,
      body: params.body,
      url: params.url,
      tag: params.tag,
    });
  } catch (error) {
    console.warn("[Push] Error enviando notificación al grupo:", error);
  }
}
