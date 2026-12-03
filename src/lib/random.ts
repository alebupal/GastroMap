/**
 * Utilidades criptográficas ligeras basadas en `globalThis.crypto.getRandomValues`
 * (CSPRNG compatible tanto con navegadores en HTTP/HTTPS como con Node.js).
 */

/** Rellena un TypedArray entero con bytes aleatorios criptográficos. */
export function fillRandomBytes(buffer: Uint8Array | Uint32Array): void {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi || typeof cryptoApi.getRandomValues !== "function") {
    throw new Error("Crypto getRandomValues is not available in this environment");
  }
  cryptoApi.getRandomValues(buffer);
}

/**
 * Devuelve un entero aleatorio uniforme en `[0, maxExclusive)` usando rechazo
 * (*rejection sampling*) para evitar sesgo de módulo.
 */
export function randomInt(maxExclusive: number): number {
  const max = Math.floor(maxExclusive);
  if (!Number.isFinite(max) || max <= 1) {
    return 0;
  }
  const range = 0x1_0000_0000; // 2^32
  if (max > range) {
    throw new RangeError("maxExclusive exceeds 32-bit range");
  }
  const limit = range - (range % max);
  const buf = new Uint32Array(1);
  let value = 0;
  do {
    fillRandomBytes(buf);
    value = buf[0];
  } while (value >= limit);
  return value % max;
}

/** Genera una cadena hexadecimal aleatoria de `byteLength` bytes (2 chars/byte). */
export function randomHex(byteLength = 6): string {
  const len = Math.max(1, Math.floor(byteLength));
  const bytes = new Uint8Array(len);
  fillRandomBytes(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
