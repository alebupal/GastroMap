import type { MetadataRoute } from "next";
import { headers } from "next/headers";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const h = await headers();
  const host = (h.get("x-forwarded-host") || h.get("host") || "")
    .split(":")[0]
    .trim()
    .toLowerCase();

  const landingUrl =
    process.env.LANDING_URL ||
    process.env.NEXT_PUBLIC_LANDING_URL ||
    "https://gastromap.duckdns.org";
  let landingHostname = "gastromap.duckdns.org";
  try {
    landingHostname = new URL(landingUrl).hostname.toLowerCase();
  } catch {
    /* Mantener dominio por defecto */
  }

  if (host === landingHostname || host === `www.${landingHostname}`) {
    return {
      rules: { userAgent: "*", allow: "/" },
      sitemap: `${landingUrl.replace(/\/$/, "")}/sitemap.xml`,
    };
  }

  // Evitar que instancias privadas o demo.gastromap.duckdns.org compitan en buscadores con la landing
  return {
    rules: { userAgent: "*", disallow: "/" },
  };
}
