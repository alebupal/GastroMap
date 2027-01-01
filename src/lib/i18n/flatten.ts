export type Messages = Record<string, string>;

export function flattenMessages(obj: unknown, prefix = ""): Messages {
  const result: Messages = {};
  if (!obj || typeof obj !== "object") return result;
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      Object.assign(result, flattenMessages(value, fullKey));
    } else if (typeof value === "string") {
      result[fullKey] = value;
    }
  }
  return result;
}

export function translateWithFallback(
  messages: Messages,
  fallback: Messages | undefined,
  key: string,
  params?: Record<string, string | number>
): string {
  let text = messages[key] ?? fallback?.[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replaceAll(`{${k}}`, String(v));
    }
  }
  return text;
}
