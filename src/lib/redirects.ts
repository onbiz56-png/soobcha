/** Разрешает только локальные пути и запрещает варианты, которые браузер может трактовать как внешний URL. */
export function safeLocalPath(value: unknown, fallback = "/account") {
  if (typeof value !== "string" || !value) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback;
  // Управляющие символы и пробелы в начале пути не должны попадать в Location.
  if (/[\u0000-\u0020\u007f]/.test(value)) return fallback;
  try {
    const base = "https://soobcha.local";
    const url = new URL(value, base);
    if (url.origin !== base) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
