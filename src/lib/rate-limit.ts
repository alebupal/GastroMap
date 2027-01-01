import { headers } from "next/headers";

interface Bucket {
  hits: number[];
  windowMs: number;
  expiresAt: number;
}

const MAX_BUCKETS = 10_000;
const ipBuckets = new Map<string, Bucket>();
const keyBuckets = new Map<string, Bucket>();

// Limpieza periódica respetando la ventana propia de cada bucket
let lastSweep = Date.now();
function sweepStore(store: Map<string, Bucket>, now: number) {
  for (const [key, b] of store) {
    if (now >= b.expiresAt) {
      store.delete(key);
    } else {
      b.hits = b.hits.filter((t) => now - t < b.windowMs);
      if (b.hits.length === 0) store.delete(key);
    }
  }
  // Si sigue por encima del máximo (p. ej. flood con IPs falsificadas), desalojar los más antiguos
  if (store.size >= MAX_BUCKETS) {
    const excess = store.size - MAX_BUCKETS + 1;
    let removed = 0;
    for (const key of store.keys()) {
      store.delete(key);
      removed++;
      if (removed >= excess) break;
    }
  }
}

function sweep(now: number) {
  if (
    now - lastSweep < 60_000 &&
    ipBuckets.size < MAX_BUCKETS &&
    keyBuckets.size < MAX_BUCKETS
  ) {
    return;
  }
  lastSweep = now;
  sweepStore(ipBuckets, now);
  sweepStore(keyBuckets, now);
}

export async function getClientIp(): Promise<string> {
  const trustProxy = String(process.env.TRUST_PROXY || "").toLowerCase() === "true";
  if (!trustProxy) {
    return "direct";
  }
  const h = await headers();
  const realIp = h.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const fwd = h.get("x-forwarded-for");
  if (fwd) {
    const parts = fwd
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return "direct";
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

  const bucket = ipBuckets.get(key) ?? {
    hits: [],
    windowMs,
    expiresAt: now + windowMs,
  };
  bucket.windowMs = windowMs;
  bucket.hits = bucket.hits.filter((t) => now - t < windowMs);

  if (bucket.hits.length >= limit) {
    const retryAfterSec = Math.ceil((windowMs - (now - bucket.hits[0])) / 1000);
    bucket.expiresAt = bucket.hits[0] + windowMs;
    ipBuckets.set(key, bucket);
    return { allowed: false, retryAfterSec };
  }

  bucket.hits.push(now);
  bucket.expiresAt = now + windowMs;
  ipBuckets.set(key, bucket);
  return { allowed: true, retryAfterSec: 0 };
}

/** Borra el contador (p. ej. tras un login correcto). */
export async function resetRateLimit(action: string, extraKey = ""): Promise<void> {
  const ip = await getClientIp();
  ipBuckets.delete(`${action}:${ip}:${extraKey}`);
}

/**
 * Límite global por clave (independiente de IP), útil como segunda barrera por cuenta en login.
 */
export function rateLimitByKey(
  action: string,
  keyPart: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const key = `${action}:global:${keyPart}`;
  const now = Date.now();
  sweep(now);

  const bucket = keyBuckets.get(key) ?? {
    hits: [],
    windowMs,
    expiresAt: now + windowMs,
  };
  bucket.windowMs = windowMs;
  bucket.hits = bucket.hits.filter((t) => now - t < windowMs);

  if (bucket.hits.length >= limit) {
    const retryAfterSec = Math.ceil((windowMs - (now - bucket.hits[0])) / 1000);
    bucket.expiresAt = bucket.hits[0] + windowMs;
    keyBuckets.set(key, bucket);
    return { allowed: false, retryAfterSec };
  }

  bucket.hits.push(now);
  bucket.expiresAt = now + windowMs;
  keyBuckets.set(key, bucket);
  return { allowed: true, retryAfterSec: 0 };
}

export function resetRateLimitByKey(action: string, keyPart: string): void {
  keyBuckets.delete(`${action}:global:${keyPart}`);
}
