import Link from "next/link";
import { formatShortDate, formatWeight } from "@/lib/format";
import { getActiveCampaignForBanner, getCampaignForecast } from "@/lib/shop-forecast";
import { getShopSettings } from "@/lib/shop-settings";

/** Верхняя полоса: стеклянная капсула с переливающейся шкалой набора веса */
export default async function ShopAnnouncement() {
  const [shop, active] = await Promise.all([getShopSettings(), getActiveCampaignForBanner()]);
  const minKg = shop.minWeightKg;
  const days = shop.deliveryDays;

  if (!active) {
    return (
      <div className="px-3 pt-2">
        <div className="container-x glass-dark flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 rounded-full px-4 py-2 text-center">
          <p className="text-xs font-semibold sm:text-sm">
            Стоп — при наборе {minKg} кг · Доставка до организатора — {days} дней после стопа
          </p>
          <p className="text-[11px] text-white/70">Ориентировочная доставка до организатора: {days} дней после стопа</p>
        </div>
      </div>
    );
  }

  const fc = await getCampaignForecast(active.c.id);
  const f = fc?.forecast;
  const collected = f?.collectedGrams ?? 0;
  const target = f?.targetGrams ?? Math.round(minKg * 1000);
  const percent = Math.min(100, Math.round((collected / Math.max(1, target)) * 100));

  return (
    <div className="px-3 pt-2">
      <div className="container-x glass-dark relative overflow-hidden rounded-full px-4 py-2">
        <div className="flex flex-col items-center justify-center gap-0.5 text-center">
          <p className="text-xs font-semibold sm:text-sm">
            Стоп — при наборе {formatWeight(target)} · Собрано {formatWeight(collected)} из {formatWeight(target)}
            {" · "}
            <Link href={`/campaigns/${active.c.slug}`} className="underline underline-offset-2 hover:text-white/90">
              Смотреть закупку
            </Link>
          </p>
          {f?.reached ? (
            <p className="text-[11px] text-white/75">
              Стоп собран! Ориентировочная доставка до организатора: {f.deliveryDate ? formatShortDate(f.deliveryDate) : `${days} дней`}
            </p>
          ) : f?.hasForecast && f.stopDate && f.deliveryDate ? (
            <p className="text-[11px] text-white/75">
              Стоп ориентировочно {formatShortDate(f.stopDate)} (при текущей скорости) · Ориентировочная доставка до организатора:{" "}
              {formatShortDate(f.deliveryDate)}
            </p>
          ) : (
            <p className="text-[11px] text-white/75">Ориентировочная доставка до организатора: {days} дней после стопа</p>
          )}
        </div>
        {/* переливающаяся шкала набора веса */}
        <div className="absolute inset-x-4 bottom-1 h-[3px] overflow-hidden rounded-full bg-white/15">
          <div className="gradient-progress h-full rounded-full transition-all" style={{ width: `${Math.max(percent, 3)}%` }} />
        </div>
      </div>
    </div>
  );
}
