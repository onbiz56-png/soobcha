const rub = new Intl.NumberFormat("ru-RU", {
  style: "currency",
  currency: "RUB",
  maximumFractionDigits: 0,
});
const num = new Intl.NumberFormat("ru-RU");

export const formatMoney = (v: number) => rub.format(v);
export const formatNumber = (v: number) => num.format(v);

export function formatDate(d: Date | string | null | undefined, withTime = false) {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  return date.toLocaleString("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "Europe/Moscow",
  });
}

export function plural(n: number, one: string, few: string, many: string) {
  const m10 = Math.abs(n) % 10;
  const m100 = Math.abs(n) % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

export function formatRemaining(ms: number) {
  if (ms <= 0) return "Сбор завершён";
  const totalMin = Math.floor(ms / 60000);
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days} ${plural(days, "день", "дня", "дней")}`);
  if (hours > 0 || days > 0) parts.push(`${hours} ${plural(hours, "час", "часа", "часов")}`);
  if (days === 0) parts.push(`${mins} ${plural(mins, "минута", "минуты", "минут")}`);
  return parts.join(" ");
}

export function slugify(s: string) {
  const map: Record<string, string> = {
    а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k",
    л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "c",
    ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
  };
  const base = s
    .toLowerCase()
    .split("")
    .map((c) => map[c] ?? c)
    .join("")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || "item";
}

/** «от 2 900 ₽», если в каталоге закупки цены разные, иначе просто цена */
export function priceFrom(min: number, max: number) {
  return min < max ? `от ${formatMoney(min)}` : formatMoney(min);
}

/** 8200 г → «8,2 кг», 500 г → «0,5 кг», 15000 г → «15 кг» */
export function formatWeight(grams: number) {
  const kg = grams / 1000;
  const s = kg >= 10 ? String(Math.round(kg)) : kg.toFixed(1).replace(".", ",").replace(",0", "");
  return `${s} кг`;
}

/** Короткая дата для прогноза: «26 января» */
export function formatShortDate(d: Date | string | null | undefined) {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  return date.toLocaleDateString("ru-RU", { day: "numeric", month: "long", timeZone: "Europe/Moscow" });
}
