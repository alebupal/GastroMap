import { z } from "zod";

export const pushSubscriptionPayloadSchema = z.object({
  endpoint: z
    .string()
    .trim()
    .url()
    .max(1000)
    .refine(
      (value) => value.startsWith("https://") || value.startsWith("http://localhost"),
      "Endpoint push debe usar HTTPS"
    ),
  keys: z.object({
    p256dh: z.string().trim().min(10).max(300),
    auth: z.string().trim().min(6).max(120),
  }),
  notifyNewPlace: z.boolean().optional(),
  notifyNewPoll: z.boolean().optional(),
});

export const pushPreferencesSchema = z.object({
  endpoint: z.string().trim().url().max(1000),
  notifyNewPlace: z.boolean(),
  notifyNewPoll: z.boolean(),
});

export interface PushNotificationPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
}

/**
 * Convierte una clave pública VAPID base64url al formato Uint8Array requerido por PushManager.
 */
export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}
