/**
 * Copia texto al portapapeles con fallback para contextos no seguros (HTTP),
 * donde `navigator.clipboard` no está disponible.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // continúa con el fallback
  }

  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-1000px";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export type ShareOrCopyResult = "shared" | "copied" | "cancelled" | "failed";

/**
 * Abre el menú nativo de compartir del sistema (Telegram, Instagram, correo, etc.)
 * y si el navegador no lo soporta, copia el contenido al portapapeles como fallback.
 */
export async function shareOrCopy(payload: {
  title?: string;
  text: string;
  url?: string;
}): Promise<ShareOrCopyResult> {
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share(payload);
      return "shared";
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") {
        return "cancelled";
      }
      // Continúa con fallback a portapapeles si falla por otra razón
    }
  }

  const fallbackText =
    payload.url && !payload.text.includes(payload.url)
      ? `${payload.text}\n${payload.url}`
      : payload.text;
  const ok = await copyText(fallbackText);
  return ok ? "copied" : "failed";
}
