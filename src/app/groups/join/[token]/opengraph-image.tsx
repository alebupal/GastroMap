import { ImageResponse } from "next/og";
import { getGroupInviteInfoAction } from "@/lib/actions/groups";
import { getT } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";
export const alt = "GastroMap";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

interface ImageProps {
  params: Promise<{ token: string }>;
}

function Pill({ children }: { children: string }) {
  return (
    <div
      style={{
        display: "flex",
        padding: "10px 24px",
        borderRadius: 999,
        background: "#ffffff",
        color: "#9a3412",
        fontSize: 30,
        fontWeight: 700,
        border: "2px solid #fed7aa",
      }}
    >
      {children}
    </div>
  );
}

/**
 * Tarjeta Open Graph (1200×630) para enlaces de invitación a grupo compartidos por WhatsApp/Telegram.
 */
export default async function Image({ params }: ImageProps) {
  const { token } = await params;
  const [info, t] = await Promise.all([getGroupInviteInfoAction(token), getT()]);

  const valid = !info.error && !info.isExpired && Boolean(info.groupName);
  const groupName = valid ? info.groupName! : "GastroMap";
  const headline = valid ? t("groups.og_headline") : t("groups.og_invalid_headline");
  const owner = valid && info.ownerName ? t("groups.og_invited_by", { owner: info.ownerName }) : "";
  const members = valid ? `${info.membersCount ?? 0} ${t("spaces.members_count")}` : "";
  const placesLabel = valid ? `${info.placesCount ?? 0} ${t("spaces.places_count")}` : "";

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
          <div style={{ display: "flex", fontSize: 38, fontWeight: 600, color: "#9a3412" }}>
            {headline}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: groupName.length > 24 ? 72 : 96,
              fontWeight: 900,
              color: "#431407",
              lineHeight: 1.05,
            }}
          >
            {groupName.length > 48 ? `${groupName.slice(0, 47)}…` : groupName}
          </div>
          {owner ? (
            <div style={{ display: "flex", fontSize: 34, color: "#7c2d12" }}>{owner}</div>
          ) : null}
        </div>

        <div style={{ display: "flex", gap: 16 }}>
          {members ? <Pill>{members}</Pill> : null}
          {placesLabel ? <Pill>{placesLabel}</Pill> : null}
        </div>
      </div>
    ),
    { ...size }
  );
}
