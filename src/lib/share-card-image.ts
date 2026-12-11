"use client";

export interface ShareCardPlaceInput {
  name: string;
  city?: string | null;
  country?: string | null;
  address?: string | null;
  priceRange?: string | null;
  rating?: number | null;
  notes?: string | null;
  tags?: string[];
}

export interface ShareCardPlanStop {
  occasionLabel: string;
  name: string;
  city?: string | null;
  priceRange?: string | null;
}

const PRICE_LABELS: Record<string, string> = {
  "€": "< 20 €",
  "€€": "20–30 €",
  "€€€": "30–40 €",
  "€€€€": "> 40 €",
};

function slugifyFilename(value: string): string {
  return (
    value
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "gastromap"
  );
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 4
): number {
  const words = text.trim().split(/\s+/);
  let line = "";
  let currentY = y;
  let linesDrawn = 0;

  for (let i = 0; i < words.length; i += 1) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      linesDrawn += 1;
      if (linesDrawn >= maxLines) {
        ctx.fillText(`${line.slice(0, Math.max(1, line.length - 1))}…`, x, currentY);
        return currentY + lineHeight;
      }
      ctx.fillText(line, x, currentY);
      line = words[i];
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, currentY);
    currentY += lineHeight;
  }
  return currentY;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCardBackdrop(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#0f172a");
  bg.addColorStop(0.55, "#1e1b4b");
  bg.addColorStop(1, "#431407");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Acentos suaves
  ctx.fillStyle = "rgba(234, 88, 12, 0.16)";
  ctx.beginPath();
  ctx.arc(width - 120, 180, 260, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(249, 115, 22, 0.10)";
  ctx.beginPath();
  ctx.arc(140, height - 160, 220, 0, Math.PI * 2);
  ctx.fill();

  // Tarjeta interior
  drawRoundedRect(ctx, 64, 84, width - 128, height - 168, 44);
  ctx.fillStyle = "rgba(15, 23, 42, 0.86)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(251, 146, 60, 0.35)";
  ctx.stroke();

  // Logo superior GastroMap
  drawRoundedRect(ctx, 112, 136, 56, 56, 16);
  ctx.fillStyle = "#ea580c";
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 28px system-ui, -apple-system, sans-serif";
  ctx.fillText("G", 129, 174);

  ctx.fillStyle = "#f8fafc";
  ctx.font = "800 30px system-ui, -apple-system, sans-serif";
  ctx.fillText("GastroMap", 184, 174);
}

async function exportCanvasPng(canvas: HTMLCanvasElement, filename: string, title: string) {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), "image/png")
  );
  if (!blob) return;

  if (typeof navigator !== "undefined" && typeof navigator.canShare === "function") {
    try {
      const file = new File([blob], filename, { type: "image/png" });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ title, files: [file] });
        return;
      }
    } catch {
      // Si el usuario cancela o no soporta archivos, caemos a descarga directa
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Genera y descarga una tarjeta PNG (1080x1350) de un restaurante lista para WhatsApp/Stories.
 */
export async function downloadPlaceShareCardPng(
  place: ShareCardPlaceInput,
  occasionLabel?: string
): Promise<void> {
  if (typeof document === "undefined") return;
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  drawCardBackdrop(ctx, width, height);

  // Chip categoría / ocasión
  let cursorY = 260;
  const badges: string[] = [];
  if (occasionLabel) badges.push(occasionLabel);
  if (place.priceRange && PRICE_LABELS[place.priceRange]) {
    badges.push(PRICE_LABELS[place.priceRange]);
  }
  if (place.rating && place.rating > 0) {
    badges.push(`★ ${place.rating}/10`);
  }

  let badgeX = 112;
  ctx.font = "bold 24px system-ui, -apple-system, sans-serif";
  for (const label of badges) {
    const textW = ctx.measureText(label).width;
    const pillW = textW + 40;
    drawRoundedRect(ctx, badgeX, cursorY, pillW, 48, 24);
    ctx.fillStyle = "rgba(234, 88, 12, 0.22)";
    ctx.fill();
    ctx.strokeStyle = "rgba(251, 146, 60, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#fed7aa";
    ctx.fillText(label, badgeX + 20, cursorY + 32);
    badgeX += pillW + 16;
  }

  cursorY += 120;
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 66px system-ui, -apple-system, sans-serif";
  cursorY = drawWrappedText(ctx, place.name, 112, cursorY, width - 224, 78, 3);

  cursorY += 20;
  const locationText = [place.city, place.country].filter(Boolean).join(", ");
  if (locationText) {
    ctx.fillStyle = "#fdba74";
    ctx.font = "600 32px system-ui, -apple-system, sans-serif";
    cursorY = drawWrappedText(ctx, `📍 ${locationText}`, 112, cursorY, width - 224, 42, 2);
  }

  if (place.address) {
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "400 28px system-ui, -apple-system, sans-serif";
    cursorY = drawWrappedText(ctx, place.address, 112, cursorY + 8, width - 224, 38, 3);
  }

  if (place.notes) {
    cursorY += 36;
    drawRoundedRect(ctx, 112, cursorY, width - 224, 210, 28);
    ctx.fillStyle = "rgba(30, 41, 59, 0.78)";
    ctx.fill();
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "italic 28px system-ui, -apple-system, sans-serif";
    drawWrappedText(ctx, `«${place.notes}»`, 144, cursorY + 56, width - 288, 40, 4);
  }

  if (place.tags && place.tags.length > 0) {
    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 26px system-ui, -apple-system, sans-serif";
    const tagsStr = place.tags
      .slice(0, 5)
      .map((t) => `#${t}`)
      .join("   ");
    ctx.fillText(tagsStr, 112, height - 200);
  }

  ctx.fillStyle = "#64748b";
  ctx.font = "600 22px system-ui, -apple-system, sans-serif";
  ctx.fillText("Recomendado con GastroMap", 112, height - 130);

  await exportCanvasPng(canvas, `${slugifyFilename(place.name)}.png`, place.name);
}

/**
 * Genera y descarga una tarjeta PNG (1080x1350) con el plan de varias paradas.
 */
export async function downloadPlanShareCardPng(
  stops: ShareCardPlanStop[],
  title: string
): Promise<void> {
  if (typeof document === "undefined" || stops.length === 0) return;
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  drawCardBackdrop(ctx, width, height);

  ctx.fillStyle = "#fdba74";
  ctx.font = "bold 28px system-ui, -apple-system, sans-serif";
  ctx.fillText("🌙 PLAN COMPLETO", 112, 260);

  ctx.fillStyle = "#ffffff";
  ctx.font = "800 54px system-ui, -apple-system, sans-serif";
  let cursorY = drawWrappedText(ctx, title, 112, 336, width - 224, 66, 2);
  cursorY += 32;

  for (let i = 0; i < Math.min(stops.length, 3); i += 1) {
    const st = stops[i];
    drawRoundedRect(ctx, 112, cursorY, width - 224, 210, 28);
    ctx.fillStyle = "rgba(30, 41, 59, 0.85)";
    ctx.fill();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#fb923c";
    ctx.font = "bold 24px system-ui, -apple-system, sans-serif";
    ctx.fillText(`PARADA ${i + 1} · ${st.occasionLabel.toUpperCase()}`, 144, cursorY + 52);

    ctx.fillStyle = "#ffffff";
    ctx.font = "800 38px system-ui, -apple-system, sans-serif";
    drawWrappedText(ctx, st.name, 144, cursorY + 108, width - 288, 46, 2);

    const meta = [st.city, st.priceRange && PRICE_LABELS[st.priceRange]].filter(Boolean).join(" · ");
    if (meta) {
      ctx.fillStyle = "#94a3b8";
      ctx.font = "600 24px system-ui, -apple-system, sans-serif";
      ctx.fillText(meta, 144, cursorY + 182);
    }

    cursorY += 236;
  }

  ctx.fillStyle = "#64748b";
  ctx.font = "600 22px system-ui, -apple-system, sans-serif";
  ctx.fillText("Generado con GastroMap", 112, height - 130);

  await exportCanvasPng(canvas, `gastromap-plan.png`, title);
}
