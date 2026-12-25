/**
 * Helper universal de descarga de archivos (Web + Android WebView nativo).
 * - En navegador web estándar usa <a download> con Object URL.
 * - En Android WebView (Capacitor), los <a download href="blob:..."> no funcionan;
 *   delegamos en el puente nativo `window.GastroMapFiles.saveFile(base64, filename, mimeType)`
 *   definido en MainActivity.java para guardar directamente en Descargas (MediaStore).
 */

interface NativeFilesBridge {
  saveFile?: (base64: string, filename: string, mimeType: string) => boolean;
}

function getNativeFilesBridge(): NativeFilesBridge | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { GastroMapFiles?: NativeFilesBridge }).GastroMapFiles;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error("file_read_error"));
    reader.readAsDataURL(blob);
  });
}

export async function downloadBlob(blob: Blob, filename: string): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const safeName = filename.trim() || "gastromap-export";
  const mimeType = blob.type || "application/octet-stream";

  const bridge = getNativeFilesBridge();
  if (bridge?.saveFile) {
    try {
      const base64 = await blobToBase64(blob);
      const ok = bridge.saveFile(base64, safeName, mimeType);
      if (ok) return true;
    } catch {
      /* Fallback a descarga estándar si falla el puente */
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

export async function downloadDataUrl(dataUrl: string, filename: string): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const safeName = filename.trim() || "gastromap-image.png";

  const bridge = getNativeFilesBridge();
  if (bridge?.saveFile && dataUrl.startsWith("data:")) {
    try {
      const commaIdx = dataUrl.indexOf(",");
      if (commaIdx > 0) {
        const meta = dataUrl.slice(5, commaIdx);
        const mimeType = meta.split(";")[0] || "image/png";
        const base64 = dataUrl.slice(commaIdx + 1);
        const ok = bridge.saveFile(base64, safeName, mimeType);
        if (ok) return true;
      }
    } catch {
      /* Fallback a descarga estándar */
    }
  }

  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  return true;
}
