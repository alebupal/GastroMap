import { headers } from "next/headers";

interface Bucket {
  hits: number[];
  windowMs: number;
  expiresAt: number;
}

const MAX_BUCKETS = 10_000;
const buckets = new Map<string, Bucket>();

// Limpieza periódica respetando la ventana propia de cada bucket
let lastSweep = Date.now();
function sweep(now: number) {
  if (now - lastSweep < 60_000 && buckets.size < MAX_BUCKETS) return;
  lastSweep = now;
  for (const [key, b] of buckets) {
    if (now >= b.expiresAt) {
      buckets.delete(key);
    } else {
      b.hits = b.hits.filter((t) => now - t < b.windowMs);
      if (b.hits.length === 0) buckets.delete(key);
    }
  }
  // Si sigue por encima del máximo (p. ej. flood con IPs falsificadas), desalojar los más antiguos
  if (buckets.size >= MAX_BUCKETS) {
    const excess = buckets.size - MAX_BUCKETS + 1;
    let removed = 0;
    for (const key of buckets.keys()) {
      buckets.delete(key);
      removed++;
      if (removed >= excess) break;
    }
  }
}

export async function getClientIp(): Promise<string> {
  const h = await headers();
  const fwd = h.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return h.get("x-real-ip") || "unknown";
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSec: number;
}

/**
 * Límite en memoria por (acción + IP [+ clave extra]). Suficiente para una instancia única.
 * @param action  nombre lógico, ej. "login"
 * @param limit   nº máximo de intentos dentro de la ventana
 * @param windowMs duración de la ventana
 */
export async function rateLimit(
  action: string,
  limit: number,
  windowMs: number,
  extraKey = ""
): Promise<RateLimitResult> {
  const ip = await getClientIp();
  const key = `${action}:${ip}:${extraKey}`;
  const now = Date.now();
  sweep(now);

  const bucket = buckets.get(key) ?? {
    hits: [],
    windowMs,
    expiresAt: now + windowMs,
  };
  bucket.windowMs = windowMs;
  bucket.hits = bucket.hits.filter((t) => now - t < windowMs);

  if (bucket.hits.length >= limit) {
    const retryAfterSec = Math.ceil((windowMs - (now - bucket.hits[0])) / 1000);
    bucket.expiresAt = bucket.hits[0] + windowMs;
    buckets.set(key, bucket);
    return { allowed: false, retryAfterSec };
  }

  bucket.hits.push(now);
  bucket.expiresAt = now + windowMs;
  buckets.set(key, bucket);
  return { allowed: true, retryAfterSec: 0 };
}

/** Borra el contador (p. ej. tras un login correcto). */
export async function resetRateLimit(action: string, extraKey = ""): Promise<void> {
  const ip = await getClientIp();
  buckets.delete(`${action}:${ip}:${extraKey}`);
}
