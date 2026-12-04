export type CurrencyRates = {
  cny: number; // курс юаня с наценкой +3%
  usd: number; // курс доллара с наценкой +3%
  cnyBase: number;
  usdBase: number;
  updatedAt: string;
};

const FALLBACK_CNY_BASE = 12.62; // ~13.00 с +3%
const FALLBACK_USD_BASE = 89.32; // ~92.00 с +3%
const MARKUP = 1.03; // +3% к курсу ЦБ

export async function getCbrRatesWithMarkup(): Promise<CurrencyRates> {
  try {
    const res = await fetch("https://www.cbr-xml-daily.ru/daily_json.js", {
      next: { revalidate: 3600 }, // обновляем раз в час
    });
    if (!res.ok) throw new Error("CBR HTTP error");
    const data = await res.json();
    const cnyRaw = Number(data?.Valute?.CNY?.Value);
    const cnyNominal = Number(data?.Valute?.CNY?.Nominal) || 1;
    const usdRaw = Number(data?.Valute?.USD?.Value);
    const usdNominal = Number(data?.Valute?.USD?.Nominal) || 1;

    const cnyBase = Number.isFinite(cnyRaw) && cnyRaw > 0 ? cnyRaw / cnyNominal : FALLBACK_CNY_BASE;
    const usdBase = Number.isFinite(usdRaw) && usdRaw > 0 ? usdRaw / usdNominal : FALLBACK_USD_BASE;

    return {
      cnyBase: Number(cnyBase.toFixed(2)),
      usdBase: Number(usdBase.toFixed(2)),
      cny: Number((cnyBase * MARKUP).toFixed(2)),
      usd: Number((usdBase * MARKUP).toFixed(2)),
      updatedAt: typeof data?.Date === "string" ? data.Date : new Date().toISOString(),
    };
  } catch {
    return {
      cnyBase: FALLBACK_CNY_BASE,
      usdBase: FALLBACK_USD_BASE,
      cny: Number((FALLBACK_CNY_BASE * MARKUP).toFixed(2)),
      usd: Number((FALLBACK_USD_BASE * MARKUP).toFixed(2)),
      updatedAt: new Date().toISOString(),
    };
  }
}
