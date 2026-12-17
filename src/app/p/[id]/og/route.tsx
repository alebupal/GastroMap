import { ImageResponse } from "next/og";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { places } from "@/db/schema";
import { verifyPlaceShareToken } from "@/lib/share-token";
import { getT } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

/**
 * Tarjeta Open Graph (1200×630) de una ficha compartida. Solo expone datos públicos
 * (nombre, ciudad, precio) y exige el mismo token firmado `?s=` que la página /p/[id].
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const token = new URL(request.url).searchParams.get("s") || undefined;
  const t = await getT();

  let name = "GastroMap";
  let subtitle = t("public_place.default_desc");
  let price = "";

  if (verifyPlaceShareToken(id, token)) {
    const [place] = await db
      .select({
        name: places.name,
        city: places.city,
        country: places.country,
        priceRange: places.priceRange,
      })
      .from(places)
      .where(and(eq(places.id, id), isNull(places.deletedAt)))
      .limit(1);

    if (place) {
      name = place.name;
      subtitle = [place.city, place.country].filter(Boolean).join(", ") || subtitle;
      price = place.priceRange && place.priceRange !== "???" ? place.priceRange : "";
    }
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "linear-gradient(135deg, #fff7ed 0%, #ffedd5 55%, #fdba74 100%)",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 72,
              height: 72,
              borderRadius: 20,
              background: "#ea580c",
              color: "#ffffff",
              fontSize: 44,
              fontWeight: 900,
            }}
          >
            G
          </div>
          <div style={{ display: "flex", fontSize: 44, fontWeight: 800, color: "#7c2d12" }}>
            GastroMap
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div
            style={{
              display: "flex",
              fontSize: name.length > 24 ? 72 : 96,
              fontWeight: 900,
              color: "#431407",
              lineHeight: 1.05,
            }}
          >
            {name.length > 48 ? `${name.slice(0, 47)}…` : name}
          </div>
          <div style={{ display: "flex", fontSize: 38, fontWeight: 600, color: "#9a3412" }}>
            {subtitle.length > 70 ? `${subtitle.slice(0, 69)}…` : subtitle}
          </div>
        </div>

        <div style={{ display: "flex", gap: 16 }}>
          {price ? (
            <div
              style={{
                display: "flex",
                padding: "10px 24px",
                borderRadius: 999,
                background: "#ffffff",
                color: "#9a3412",
                fontSize: 32,
                fontWeight: 800,
                border: "2px solid #fed7aa",
              }}
            >
              {price}
            </div>
          ) : null}
        </div>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}
