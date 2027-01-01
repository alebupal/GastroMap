import {
  isAllowedInternalAiHost,
  isAlwaysBlockedIpOrHost,
  isPrivateOrLoopbackIp,
  isValidAiBaseUrl,
} from "@/lib/ai/config";

type DnsLookupFn = (
  hostname: string,
  options: { all: true }
) => Promise<Array<{ address: string }>>;

async function resolveHostIpsServerSide(host: string): Promise<string[]> {
  if (typeof window !== "undefined") return [];
  try {
    // Carga perezosa solo en servidor Node.js para mantener compatibilidad con el bundle WebView de Android.
    const dnsModuleName = "node:dns/promises";
    const dnsMod = (await import(/* @vite-ignore */ dnsModuleName)) as {
      lookup?: DnsLookupFn;
    };
    if (typeof dnsMod.lookup !== "function") return [];
    const records = await dnsMod.lookup(host, { all: true });
    return records.map((r) => r.address);
  } catch {
    return [];
  }
}

/**
 * Valida una URL saliente de IA / SearXNG incluyendo resolución DNS previa en servidor
 * para mitigar DNS rebinding hacia IMDS o redes internas no autorizadas.
 */
export async function assertSafeAiUrl(rawUrl: string): Promise<boolean> {
  if (!isValidAiBaseUrl(rawUrl)) return false;
  try {
    const url = new URL(rawUrl.trim());
    const host = url.hostname.toLowerCase().replace(/\.+$/, "").replace(/^\[|\]$/g, "");
    if (isAlwaysBlockedIpOrHost(host)) return false;
    const internalAllowed = isAllowedInternalAiHost(host);

    if (typeof window === "undefined") {
      const isLiteralIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":");
      const addresses = await resolveHostIpsServerSide(host);
      if (!isLiteralIp && addresses.length === 0) {
        // Fail-closed en servidor si no se puede resolver DNS
        return false;
      }
      for (const addr of addresses) {
        if (isAlwaysBlockedIpOrHost(addr)) return false;
        if (isPrivateOrLoopbackIp(addr) && !internalAllowed) return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}
