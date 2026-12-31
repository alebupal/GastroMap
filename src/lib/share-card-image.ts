"use client";

import { downloadBlob } from "@/lib/download-file";
import { generateQrMatrix } from "@/lib/qr";
import { SITE_DISPLAY_URL } from "@/lib/site-config";

export type StoryTheme = "warm" | "dark" | "light";

export interface ShareCardListStoryStop {
  name: string;
  city?: string | null;
  priceRange?: string | null;
  note?: string | null;
  tag?: string | null;
}

export interface ShareCardListStoryInput {
  title: string;
  subtitle?: string | null;
  author?: string | null;
  stops: ShareCardListStoryStop[];
  qrUrl?: string | null;
  theme?: StoryTheme;
  hideWatermark?: boolean;
  ctaLabel?: string;
  moreLabel?: (extra: number) => string;
}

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
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") {
        return;
      }
      // Si no soporta archivos o falla, caemos a descarga directa
    }
  }

  await downloadBlob(blob, filename);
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

  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 22px system-ui, -apple-system, sans-serif";
  ctx.fillText(`Recomendado con GastroMap  ·  ${SITE_DISPLAY_URL}`, 112, height - 130);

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

  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 22px system-ui, -apple-system, sans-serif";
  ctx.fillText(`Generado con GastroMap  ·  ${SITE_DISPLAY_URL}`, 112, height - 130);

  await exportCanvasPng(canvas, `gastromap-plan.png`, title);
}

/**
 * Dibuja un código QR nítido en el Canvas a partir de la matriz booleana nativa.
 */
function drawQrCode(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number
): boolean {
  const matrix = generateQrMatrix(text);
  if (!matrix || matrix.length === 0) return false;
  const count = matrix.length;
  const quiet = 12;
  drawRoundedRect(ctx, x, y, size, size, 18);
  ctx.fillStyle = "#ffffff";
  ctx.fill();

  const inner = size - quiet * 2;
  const cell = inner / count;
  ctx.fillStyle = "#0f172a";
  for (let r = 0; r < count; r += 1) {
    for (let c = 0; c < count; c += 1) {
      if (matrix[r][c]) {
        ctx.fillRect(
          x + quiet + c * cell,
          y + quiet + r * cell,
          Math.ceil(cell),
          Math.ceil(cell)
        );
      }
    }
  }
  return true;
}

/**
 * Genera y descarga/comparte una imagen vertical PNG (1080x1920) formato Story
 * con márgenes seguros (~260px arriba y ~300px abajo) para Instagram/WhatsApp Status.
 */
export async function downloadListStoryPng(
  input: ShareCardListStoryInput
): Promise<void> {
  if (typeof document === "undefined" || input.stops.length === 0) return;

  const width = 1080;
  const height = 1920;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const theme: StoryTheme = input.theme || "warm";
  const isLight = theme === "light";

  // 1. Fondo por tema
  const grad = ctx.createLinearGradient(0, 0, width, height);
  if (theme === "light") {
    grad.addColorStop(0, "#fff7ed");
    grad.addColorStop(0.55, "#faf8ff");
    grad.addColorStop(1, "#ffedd5");
  } else if (theme === "dark") {
    grad.addColorStop(0, "#0b1120");
    grad.addColorStop(1, "#1e293b");
  } else {
    grad.addColorStop(0, "#1c120d");
    grad.addColorStop(0.45, "#0f172a");
    grad.addColorStop(1, "#3b1506");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Halos decorativos suaves
  ctx.fillStyle = isLight ? "rgba(234, 88, 12, 0.12)" : "rgba(234, 88, 12, 0.22)";
  ctx.beginPath();
  ctx.arc(width - 140, 290, 280, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = isLight ? "rgba(249, 115, 22, 0.08)" : "rgba(249, 115, 22, 0.14)";
  ctx.beginPath();
  ctx.arc(120, height - 360, 260, 0, Math.PI * 2);
  ctx.fill();

  const textPrimary = isLight ? "#0f172a" : "#f8fafc";
  const textSecondary = isLight ? "#475569" : "#cbd5e1";
  const textMuted = isLight ? "#64748b" : "#94a3b8";
  const cardBg = isLight ? "rgba(255, 255, 255, 0.90)" : "rgba(30, 41, 59, 0.72)";
  const cardStroke = isLight ? "rgba(234, 88, 12, 0.18)" : "rgba(148, 163, 184, 0.22)";

  // 2. Cabecera dentro del margen seguro superior (y >= 250)
  const padX = 76;
  let cursorY = 256;

  if (!input.hideWatermark) {
    drawRoundedRect(ctx, padX, cursorY, 44, 44, 12);
    ctx.fillStyle = "#ea580c";
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 24px system-ui, -apple-system, sans-serif";
    ctx.fillText("G", padX + 13, cursorY + 31);

    ctx.fillStyle = textPrimary;
    ctx.font = "800 26px system-ui, -apple-system, sans-serif";
    ctx.fillText("GastroMap", padX + 58, cursorY + 31);

    if (input.author) {
      ctx.fillStyle = "#f97316";
      ctx.font = "700 24px system-ui, -apple-system, sans-serif";
      const authorW = ctx.measureText(input.author).width;
      ctx.fillText(input.author, width - padX - authorW, cursorY + 30);
    }
    cursorY += 72;
  } else if (input.author) {
    ctx.fillStyle = "#f97316";
    ctx.font = "700 26px system-ui, -apple-system, sans-serif";
    ctx.fillText(input.author, padX, cursorY + 26);
    cursorY += 52;
  }

  // Título principal
  ctx.fillStyle = textPrimary;
  ctx.font = "800 58px system-ui, -apple-system, sans-serif";
  cursorY = drawWrappedText(ctx, input.title, padX, cursorY + 46, width - padX * 2, 68, 2);

  if (input.subtitle) {
    ctx.fillStyle = textSecondary;
    ctx.font = "600 27px system-ui, -apple-system, sans-serif";
    cursorY = drawWrappedText(ctx, input.subtitle, padX, cursorY + 6, width - padX * 2, 34, 1);
  }
  cursorY += 22;

  // 3. Cuerpo: hasta 8 paradas numeradas adaptando altura
  const maxStops = 8;
  const shown = input.stops.slice(0, maxStops);
  const extraCount = Math.max(0, input.stops.length - shown.length);

  const footerTop = 1430; // Deja > 290px libres abajo para UI de Instagram/WhatsApp
  const moreHeight = extraCount > 0 ? 58 : 0;
  const availableListHeight = Math.max(420, footerTop - cursorY - moreHeight - 24);
  const gap = shown.length > 6 ? 12 : 16;
  const cardH = Math.min(118, Math.floor((availableListHeight - gap * (shown.length - 1)) / shown.length));

  for (let i = 0; i < shown.length; i += 1) {
    const st = shown[i];
    drawRoundedRect(ctx, padX, cursorY, width - padX * 2, cardH, 24);
    ctx.fillStyle = cardBg;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = cardStroke;
    ctx.stroke();

    // Número circular
    const numR = 21;
    const cx = padX + 42;
    const cy = cursorY + cardH / 2;
    ctx.fillStyle = "#ea580c";
    ctx.beginPath();
    ctx.arc(cx, cy, numR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 22px system-ui, -apple-system, sans-serif";
    const numStr = String(i + 1);
    const nw = ctx.measureText(numStr).width;
    ctx.fillText(numStr, cx - nw / 2, cy + 8);

    // Rango de precio a la derecha
    const priceText = st.priceRange ? PRICE_LABELS[st.priceRange] || st.priceRange : "";
    let rightReserve = 28;
    if (priceText) {
      ctx.font = "800 21px system-ui, -apple-system, sans-serif";
      const pw = ctx.measureText(priceText).width;
      const pillW = pw + 26;
      const pillX = width - padX - 24 - pillW;
      const pillY = cy - 18;
      drawRoundedRect(ctx, pillX, pillY, pillW, 36, 18);
      ctx.fillStyle = isLight ? "rgba(245, 158, 11, 0.16)" : "rgba(251, 146, 60, 0.18)";
      ctx.fill();
      ctx.fillStyle = isLight ? "#b45309" : "#fdba74";
      ctx.fillText(priceText, pillX + 13, pillY + 25);
      rightReserve = pillW + 44;
    }

    // Nombre
    const textX = padX + 82;
    const maxTextW = width - padX - textX - rightReserve;
    ctx.fillStyle = textPrimary;
    ctx.font = `800 ${cardH < 96 ? 27 : 30}px system-ui, -apple-system, sans-serif`;
    const firstLineY = cardH < 96 ? cursorY + 38 : cursorY + 46;
    drawWrappedText(ctx, st.name, textX, firstLineY, maxTextW, 34, 1);

    // Sublínea: ciudad + nota/tag corta
    const subParts = [st.city, st.tag ? `#${st.tag}` : "", st.note].filter(Boolean);
    if (subParts.length > 0) {
      ctx.fillStyle = textMuted;
      ctx.font = "600 21px system-ui, -apple-system, sans-serif";
      drawWrappedText(ctx, subParts.join(" · "), textX, firstLineY + 34, maxTextW, 26, 1);
    }

    cursorY += cardH + gap;
  }

  if (extraCount > 0) {
    const moreText = input.moreLabel
      ? input.moreLabel(extraCount)
      : `+${extraCount} sitios más en el mapa`;
    ctx.font = "700 24px system-ui, -apple-system, sans-serif";
    const mw = ctx.measureText(moreText).width;
    const pillW = mw + 44;
    const pillX = (width - pillW) / 2;
    drawRoundedRect(ctx, pillX, cursorY + 4, pillW, 46, 23);
    ctx.fillStyle = isLight ? "rgba(234, 88, 12, 0.12)" : "rgba(234, 88, 12, 0.22)";
    ctx.fill();
    ctx.fillStyle = isLight ? "#c2410c" : "#fdba74";
    ctx.fillText(moreText, pillX + 22, cursorY + 35);
  }

  // 4. Pie seguro (termina antes de y = 1620 → ~300px libres abajo)
  const footerY = 1456;
  const qrSize = 152;
  let drewQr = false;
  if (input.qrUrl) {
    drewQr = drawQrCode(ctx, input.qrUrl, padX, footerY, qrSize);
  }

  const ctaX = drewQr ? padX + qrSize + 30 : padX;
  if (!input.hideWatermark) {
    ctx.fillStyle = textPrimary;
    ctx.font = "800 30px system-ui, -apple-system, sans-serif";
    ctx.fillText(`GastroMap  ·  ${SITE_DISPLAY_URL}`, ctaX, footerY + (drewQr ? 60 : 54));
  }
  ctx.fillStyle = textSecondary;
  ctx.font = "600 24px system-ui, -apple-system, sans-serif";
  drawWrappedText(
    ctx,
    input.ctaLabel || (drewQr ? "Escanea para abrir el mapa interactivo" : "Explora esta ruta en GastroMap"),
    ctaX,
    footerY + (drewQr ? 102 : 94),
    width - ctaX - padX,
    30,
    2
  );

  await exportCanvasPng(canvas, `${slugifyFilename(input.title)}-story.png`, input.title);
}
