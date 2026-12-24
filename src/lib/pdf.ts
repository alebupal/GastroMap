/**
 * Generador nativo de documentos PDF (Estándar PDF 1.4) sin dependencias externas.
 * Produce un archivo PDF válido con tipografía vectorial Helvetica y codificación WinAnsi.
 */

export interface PdfPlaceItem {
  name: string;
  city?: string | null;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  googleMapsUrl?: string | null;
  priceRange?: string | null;
  rating?: number | null;
  notes?: string | null;
  dayLabel?: string | null;
  stopNote?: string | null;
  occasions?: string[];
  tags?: string[];
}

/**
 * Convierte caracteres latinos y símbolos españoles al mapa de bytes WinAnsiEncoding
 * y escapa caracteres de control de cadenas de texto PDF.
 */
function encodePdfString(str: string): string {
  if (!str) return "";
  let out = "";
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    switch (code) {
      case 92: // \
        out += "\\\\";
        break;
      case 40: // (
        out += "\\(";
        break;
      case 41: // )
        out += "\\)";
        break;
      // Caracteres españoles e internacionales comunes en WinAnsi
      case 225: out += "\\341"; break; // á
      case 233: out += "\\351"; break; // é
      case 237: out += "\\355"; break; // í
      case 243: out += "\\363"; break; // ó
      case 250: out += "\\372"; break; // ú
      case 241: out += "\\361"; break; // ñ
      case 252: out += "\\374"; break; // ü
      case 193: out += "\\301"; break; // Á
      case 201: out += "\\311"; break; // É
      case 205: out += "\\315"; break; // Í
      case 211: out += "\\323"; break; // Ó
      case 218: out += "\\332"; break; // Ú
      case 209: out += "\\321"; break; // Ñ
      case 220: out += "\\334"; break; // Ü
      case 191: out += "\\277"; break; // ¿
      case 161: out += "\\241"; break; // ¡
      case 8364: out += "\\200"; break;  // € (Euro en WinAnsiEncoding)
      default:
        if (code >= 32 && code <= 126) {
          out += str[i];
        } else if (code >= 160 && code <= 255) {
          out += "\\" + code.toString(8).padStart(3, "0");
        } else {
          out += " ";
        }
    }
  }
  return out;
}

export function generatePlacesPdf(
  places: PdfPlaceItem[],
  title: string = "GastroMap",
  locale: "es" | "en" = "es"
): Uint8Array {
  const isEn = locale === "en";
  const labels = {
    eyebrow: isEn ? "GASTROMAP  -  RESTAURANT GUIDE" : "GASTROMAP  -  GUIA DE RESTAURANTES",
    countOne: isEn ? "1 place" : "1 establecimiento",
    countMany: (n: number) => (isEn ? `${n} places` : `${n} establecimientos`),
    exported: (date: string, count: string) =>
      isEn ? `Exported on ${date}  |  ${count}` : `Exportado el ${date}  |  ${count}`,
    unassignedDay: isEn ? "Unassigned day" : "Sin dia asignado",
    occasions: isEn ? "Occasions" : "Planes",
    openMaps: isEn ? "Open location in Google Maps ->" : "Abrir ubicacion en Google Maps ->",
    pageOf: (cur: number, tot: number) =>
      isEn ? `Page ${cur} of ${tot}` : `Página ${cur} de ${tot}`,
  };
  const PAGE_WIDTH = 595.28;  // A4 ancho en puntos (72 dpi)
  const PAGE_HEIGHT = 841.89; // A4 alto en puntos
  const MARGIN_LEFT = 45;
  const MARGIN_RIGHT = 45;
  const MARGIN_TOP = 50;
  const MARGIN_BOTTOM = 50;
  const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT;

  interface PageAnnot {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    url: string;
  }

  interface PageContent {
    commands: string[];
    annots: PageAnnot[];
  }

  const pages: PageContent[] = [];
  let currentPage: PageContent = { commands: [], annots: [] };
  let currentY = PAGE_HEIGHT - MARGIN_TOP;

  function startNewPage() {
    if (currentPage.commands.length > 0) {
      pages.push(currentPage);
    }
    currentPage = { commands: [], annots: [] };
    currentY = PAGE_HEIGHT - MARGIN_TOP;
  }

  // Encabezado editorial en la primera página (banner naranja GastroMap)
  function drawFirstPageHeader() {
    const headerHeight = 76;
    const headerY = currentY - headerHeight;
    currentPage.commands.push(
      // Banner principal naranja GastroMap (#ea580c)
      `0.918 0.345 0.047 rg`,
      `${MARGIN_LEFT} ${headerY} ${CONTENT_WIDTH} ${headerHeight} re f`,
      // Franja inferior de acento ámbar (#f59e0b)
      `0.961 0.620 0.043 rg`,
      `${MARGIN_LEFT} ${headerY} ${CONTENT_WIDTH} 3.5 re f`,
      // Eyebrow
      `BT`,
      `/F2 7.5 Tf`,
      `1.0 0.91 0.82 rg`,
      `${MARGIN_LEFT + 18} ${headerY + headerHeight - 19} Td`,
      `(${encodePdfString(labels.eyebrow)}) Tj`,
      `ET`,
      // Enlace web oficial a la derecha del eyebrow
      `BT`,
      `/F1 7.5 Tf`,
      `1.0 0.95 0.89 rg`,
      `${PAGE_WIDTH - MARGIN_RIGHT - 134} ${headerY + headerHeight - 19} Td`,
      `(${encodePdfString("https://gastromap.duckdns.org/")}) Tj`,
      `ET`,
      // Título principal
      `BT`,
      `/F2 21 Tf`,
      `1 1 1 rg`,
      `${MARGIN_LEFT + 18} ${headerY + headerHeight - 44} Td`,
      `(${encodePdfString(title.length > 38 ? title.slice(0, 35) + "..." : title)}) Tj`,
      `ET`
    );

    const dateStr = new Date().toLocaleDateString(isEn ? "en-US" : "es-ES", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    const countLabel =
      places.length === 1 ? labels.countOne : labels.countMany(places.length);
    currentPage.commands.push(
      `BT`,
      `/F1 9 Tf`,
      `1.0 0.93 0.86 rg`,
      `${MARGIN_LEFT + 18} ${headerY + 14} Td`,
      `(${encodePdfString(labels.exported(dateStr, countLabel))}) Tj`,
      `ET`
    );
    currentPage.annots.push({
      x1: PAGE_WIDTH - MARGIN_RIGHT - 136,
      y1: headerY + headerHeight - 22,
      x2: PAGE_WIDTH - MARGIN_RIGHT - 14,
      y2: headerY + headerHeight - 10,
      url: "https://gastromap.duckdns.org/",
    });
    currentY = headerY - 22;
  }

  drawFirstPageHeader();

  // Si hay días asignados (Modo Viaje), agrupar preservando el orden de aparición
  const hasDayLabels = places.some((p) => Boolean(p.dayLabel?.trim()));
  const orderedEntries: Array<{
    place: PdfPlaceItem;
    index: number;
    dayHeader?: string | null;
  }> = [];

  if (hasDayLabels) {
    const dayGroups = new Map<string, PdfPlaceItem[]>();
    for (const p of places) {
      const key = p.dayLabel?.trim() || "";
      const arr = dayGroups.get(key) || [];
      arr.push(p);
      dayGroups.set(key, arr);
    }
    const keys = Array.from(dayGroups.keys()).filter(Boolean);
    if (dayGroups.has("")) keys.push("");
    for (const key of keys) {
      const groupItems = dayGroups.get(key) || [];
      groupItems.forEach((place, idx) => {
        orderedEntries.push({
          place,
          index: idx,
          dayHeader: idx === 0 ? key || labels.unassignedDay : null,
        });
      });
    }
  } else {
    places.forEach((place, idx) => {
      orderedEntries.push({ place, index: idx, dayHeader: null });
    });
  }

  // Renderizar cada establecimiento como tarjeta moderna
  orderedEntries.forEach(({ place, index, dayHeader }) => {
    if (dayHeader) {
      if (currentY - 34 < MARGIN_BOTTOM + 40) {
        startNewPage();
      }
      currentPage.commands.push(
        `1.0 0.969 0.929 rg`,
        `${MARGIN_LEFT} ${currentY - 18} ${CONTENT_WIDTH} 22 re f`,
        `0.918 0.345 0.047 rg`,
        `${MARGIN_LEFT} ${currentY - 18} 3 22 re f`,
        `BT`,
        `/F2 9.5 Tf`,
        `0.761 0.255 0.047 rg`,
        `${MARGIN_LEFT + 11} ${currentY - 10} Td`,
        `(${encodePdfString(dayHeader.toUpperCase())}) Tj`,
        `ET`
      );
      currentY -= 28;
    }

    const locParts = [place.city, place.address].filter(Boolean).join(" - ");
    const mapsUrl =
      place.googleMapsUrl ||
      (place.latitude != null && place.longitude != null
        ? `https://www.google.com/maps/search/?api=1&query=${place.latitude},${place.longitude}`
        : null);
    const combinedNotes = [place.stopNote?.trim(), place.notes?.trim()]
      .filter((val, idx, arr) => Boolean(val) && arr.indexOf(val) === idx)
      .join(" | ");

    let neededHeight = 36;
    if (locParts) neededHeight += 13;
    if (mapsUrl) neededHeight += 14;
    if (place.occasions && place.occasions.length > 0) neededHeight += 13;
    if (place.tags && place.tags.length > 0) neededHeight += 12;
    if (combinedNotes) neededHeight += 15;
    neededHeight += 10; // Padding inferior

    if (currentY - neededHeight < MARGIN_BOTTOM + 30) {
      startNewPage();
      currentPage.commands.push(
        `0.918 0.345 0.047 rg`,
        `${MARGIN_LEFT} ${currentY - 2} ${CONTENT_WIDTH} 2 re f`,
        `BT`,
        `/F1 8 Tf`,
        `0.45 0.50 0.58 rg`,
        `${MARGIN_LEFT} ${currentY - 13} Td`,
        `(${encodePdfString(`${title} - Continuación`)}) Tj`,
        `ET`
      );
      currentY -= 24;
    }

    const boxHeight = neededHeight - 8;
    const boxBottom = currentY - boxHeight;

    // Tarjeta blanca con borde suave y barra lateral naranja (#ea580c)
    currentPage.commands.push(
      `0.985 0.988 0.996 rg`,
      `${MARGIN_LEFT} ${boxBottom} ${CONTENT_WIDTH} ${boxHeight} re f`,
      `0.886 0.910 0.941 RG`,
      `0.6 w`,
      `${MARGIN_LEFT} ${boxBottom} ${CONTENT_WIDTH} ${boxHeight} re S`,
      // Barra lateral de acento naranja
      `0.918 0.345 0.047 rg`,
      `${MARGIN_LEFT} ${boxBottom} 3.5 ${boxHeight} re f`
    );

    // Badge numérico de parada
    const numStr = String(index + 1);
    const badgeSize = 18;
    const badgeX = MARGIN_LEFT + 12;
    const badgeY = currentY - 23;
    currentPage.commands.push(
      `1.0 0.945 0.886 rg`,
      `${badgeX} ${badgeY} ${badgeSize} ${badgeSize} re f`,
      `0.988 0.729 0.455 RG`,
      `0.6 w`,
      `${badgeX} ${badgeY} ${badgeSize} ${badgeSize} re S`,
      `BT`,
      `/F2 9 Tf`,
      `0.761 0.255 0.047 rg`,
      `${badgeX + (numStr.length > 1 ? 4 : 6.5)} ${badgeY + 5.5} Td`,
      `(${encodePdfString(numStr)}) Tj`,
      `ET`
    );

    // 1. Título y pastilla de precio
    const maxTitleLen = 46;
    const nameStr =
      place.name.length > maxTitleLen ? place.name.slice(0, maxTitleLen - 3) + "..." : place.name;

    let rawPrice = (place.priceRange || "").trim();
    if (rawPrice.toUpperCase().includes("EUR")) {
      const eurCount = (rawPrice.match(/EUR/gi) || []).length;
      rawPrice = "€".repeat(Math.min(4, Math.max(1, eurCount)));
    }
    const priceMap: Record<string, string> = {
      "€": "< 20 €",
      "€€": "20-30 €",
      "€€€": "30-40 €",
      "€€€€": "> 40 €",
    };
    const priceStr = rawPrice && priceMap[rawPrice] ? priceMap[rawPrice] : rawPrice;

    const textLeft = MARGIN_LEFT + 38;
    currentPage.commands.push(
      `BT`,
      `/F2 11.5 Tf`,
      `0.059 0.090 0.165 rg`,
      `${textLeft} ${currentY - 18} Td`,
      `(${encodePdfString(nameStr)}) Tj`,
      `ET`
    );

    if (priceStr) {
      const pillW = Math.max(46, priceStr.length * 5.6 + 14);
      const pillH = 16;
      const pillX = PAGE_WIDTH - MARGIN_RIGHT - pillW - 12;
      const pillY = currentY - 22;
      currentPage.commands.push(
        `1.0 0.945 0.886 rg`,
        `${pillX} ${pillY} ${pillW} ${pillH} re f`,
        `0.988 0.729 0.455 RG`,
        `0.5 w`,
        `${pillX} ${pillY} ${pillW} ${pillH} re S`,
        `BT`,
        `/F2 8 Tf`,
        `0.761 0.255 0.047 rg`,
        `${pillX + 7} ${pillY + 5} Td`,
        `(${encodePdfString(priceStr)}) Tj`,
        `ET`
      );
    }

    let cursorY = currentY - 34;

    // 2. Ciudad y Dirección
    if (locParts) {
      currentPage.commands.push(
        `BT`,
        `/F1 8.5 Tf`,
        `0.278 0.333 0.412 rg`,
        `${textLeft} ${cursorY} Td`,
        `(${encodePdfString(locParts)}) Tj`,
        `ET`
      );
      cursorY -= 13;
    }

    // 3. Ocasiones / Planes
    if (place.occasions && place.occasions.length > 0) {
      const occText = `${labels.occasions}: ${place.occasions.join(", ")}`;
      currentPage.commands.push(
        `BT`,
        `/F1 8 Tf`,
        `0.392 0.455 0.545 rg`,
        `${textLeft} ${cursorY} Td`,
        `(${encodePdfString(occText)}) Tj`,
        `ET`
      );
      cursorY -= 12;
    }

    // 4. Etiquetas
    if (place.tags && place.tags.length > 0) {
      const tagsText = place.tags.map((tg) => `#${tg}`).join("  ");
      currentPage.commands.push(
        `BT`,
        `/F1 7.5 Tf`,
        `0.918 0.345 0.047 rg`,
        `${textLeft} ${cursorY} Td`,
        `(${encodePdfString(tagsText)}) Tj`,
        `ET`
      );
      cursorY -= 12;
    }

    // 5. Notas / Comentario
    if (combinedNotes) {
      const truncatedNotes =
        combinedNotes.length > 105 ? combinedNotes.slice(0, 102) + "..." : combinedNotes;
      currentPage.commands.push(
        `BT`,
        `/F1 8 Tf`,
        `0.200 0.255 0.333 rg`,
        `${textLeft} ${cursorY} Td`,
        `(${encodePdfString(`"${truncatedNotes}"`)}) Tj`,
        `ET`
      );
      cursorY -= 13;
    }

    // 6. Enlace limpio y clicable a Google Maps
    if (mapsUrl) {
      const label = labels.openMaps;
      currentPage.commands.push(
        `BT`,
        `/F2 8 Tf`,
        `0.114 0.306 0.847 rg`,
        `${textLeft} ${cursorY} Td`,
        `(${encodePdfString(label)}) Tj`,
        `ET`
      );
      currentPage.annots.push({
        x1: textLeft,
        y1: cursorY - 2,
        x2: textLeft + 148,
        y2: cursorY + 9,
        url: mapsUrl,
      });
    }

    currentY = boxBottom - 10; // Espacio entre tarjetas
  });

  if (currentPage.commands.length > 0) {
    pages.push(currentPage);
  }

  // Pie de página limpio con marca y numeración en todas las páginas
  const totalPagesCount = pages.length;
  pages.forEach((page, idx) => {
    const leftText = "GastroMap  |  gastromap.duckdns.org";
    const rightText = labels.pageOf(idx + 1, totalPagesCount);
    page.commands.push(
      `0.886 0.910 0.941 RG`,
      `0.6 w`,
      `${MARGIN_LEFT} 38 m ${PAGE_WIDTH - MARGIN_RIGHT} 38 l S`,
      `BT`,
      `/F1 7.5 Tf`,
      `0.52 0.57 0.64 rg`,
      `${MARGIN_LEFT} 25 Td`,
      `(${encodePdfString(leftText)}) Tj`,
      `ET`,
      `BT`,
      `/F2 7.5 Tf`,
      `0.40 0.45 0.52 rg`,
      `${PAGE_WIDTH - MARGIN_RIGHT - 62} 25 Td`,
      `(${encodePdfString(rightText)}) Tj`,
      `ET`
    );
  });

  // Ensamblar la estructura estándar de objetos PDF
  // Obj 1: Catalog
  // Obj 2: Pages
  // Obj 3: Font F1 (Helvetica)
  // Obj 4: Font F2 (Helvetica-Bold)
  // Obj 5..: Page Objects y Content Streams
  const pdfChunks: string[] = [];
  const offsets: number[] = [];

  function addChunk(str: string): number {
    const offset = pdfChunks.reduce((acc, c) => acc + c.length, 0);
    pdfChunks.push(str);
    return offset;
  }

  addChunk("%PDF-1.4\n%âãÏÓ\n");

  const fontF1ObjId = 3;
  const fontF2ObjId = 4;
  const firstPageObjId = 5;

  // Obj 1: Catalog
  offsets[1] = addChunk(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`);

  // Obj 2: Pages
  const pageObjIds: number[] = [];
  for (let i = 0; i < pages.length; i++) {
    pageObjIds.push(firstPageObjId + i * 2);
  }
  const kidsStr = pageObjIds.map((id) => `${id} 0 R`).join(" ");
  offsets[2] = addChunk(
    `2 0 obj\n<< /Type /Pages /Kids [${kidsStr}] /Count ${pages.length} >>\nendobj\n`
  );

  // Obj 3: Font F1 (Helvetica con WinAnsiEncoding)
  offsets[fontF1ObjId] = addChunk(
    `3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n`
  );

  // Obj 4: Font F2 (Helvetica-Bold con WinAnsiEncoding)
  offsets[fontF2ObjId] = addChunk(
    `4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n`
  );

  // Objetos de cada página
  for (let i = 0; i < pages.length; i++) {
    const pageId = firstPageObjId + i * 2;
    const contentId = pageId + 1;
    const streamContent = pages[i].commands.join("\n") + "\n";
    const streamLength = streamContent.length;

    const annotsStr = pages[i].annots.length > 0
      ? ` /Annots [ ${pages[i].annots.map(a => `<< /Type /Annot /Subtype /Link /Rect [${Math.round(a.x1)} ${Math.round(a.y1)} ${Math.round(a.x2)} ${Math.round(a.y2)}] /Border [0 0 0] /A << /Type /Action /S /URI /URI (${a.url}) >> >>`).join(" ")} ]`
      : "";

    // Page object
    offsets[pageId] = addChunk(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Contents ${contentId} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >>${annotsStr} >>\nendobj\n`
    );

    // Stream object
    offsets[contentId] = addChunk(
      `${contentId} 0 obj\n<< /Length ${streamLength} >>\nstream\n${streamContent}endstream\nendobj\n`
    );
  }

  // Cross-reference table (xref)
  const xrefOffset = pdfChunks.reduce((acc, c) => acc + c.length, 0);
  const totalObjects = 4 + pages.length * 2;

  let xrefStr = `xref\n0 ${totalObjects + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= totalObjects; i++) {
    const off = offsets[i] || 0;
    xrefStr += off.toString().padStart(10, "0") + " 00000 n \n";
  }

  const trailerStr = `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  addChunk(xrefStr + trailerStr);

  const finalString = pdfChunks.join("");
  const buffer = new Uint8Array(finalString.length);
  for (let i = 0; i < finalString.length; i++) {
    buffer[i] = finalString.charCodeAt(i) & 0xff;
  }

  return buffer;
}
