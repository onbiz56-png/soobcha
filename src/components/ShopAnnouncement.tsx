import Link from "next/link";
import { formatShortDate, formatWeight } from "@/lib/format";
import { getActiveCampaignForBanner, getCampaignForecast } from "@/lib/shop-forecast";
import { getShopSettings } from "@/lib/shop-settings";

export default async function ShopAnnouncement() {
  const [shop, active] = await Promise.all([getShopSettings(), getActiveCampaignForBanner()]);
  const minKg = shop.minWeightKg;
  const days = shop.deliveryDays;

  if (!active) {
    return (
      <div className="bg-olive text-white">
        <div className="container-x flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 py-2 text-center">
          <p className="text-xs font-semibold sm:text-sm">
            Стоп — при наборе {minKg} кг · Доставка до организатора — {days} дней после стопа
          </p>
          <p className="text-[11px] text-white/80">Ориентировочная доставка до организатора: {days} дней после стопа</p>
        </div>
      </div>
    );
  }

  const fc = await getCampaignForecast(active.c.id);
  const f = fc?.forecast;
  const collected = f?.collectedGrams ?? 0;
  const target = f?.targetGrams ?? Math.round(minKg * 1000);

  return (
    <div className="bg-olive text-white">
      <div className="container-x flex flex-col items-center justify-center gap-0.5 py-2 text-center">
        <p className="text-xs font-semibold sm:text-sm">
          Стоп — при наборе {formatWeight(target)} · Собрано {formatWeight(collected)} из {formatWeight(target)}
          {" · "}
          <Link href={`/campaigns/${active.c.slug}`} className="underline underline-offset-2 hover:text-white/90">
            Смотреть закупку
          </Link>
        </p>
        {f?.reached ? (
          <p className="text-[11px] text-white/85">
            Стоп собран! Ориентировочная доставка до организатора: {f.deliveryDate ? formatShortDate(f.deliveryDate) : `${days} дней`}
          </p>
        ) : f?.hasForecast && f.stopDate && f.deliveryDate ? (
          <p className="text-[11px] text-white/85">
            Стоп ориентировочно {formatShortDate(f.stopDate)} (при текущей скорости) · Ориентировочная доставка до организатора:{" "}
            {formatShortDate(f.deliveryDate)}
          </p>
        ) : (
          <p className="text-[11px] text-white/85">Ориентировочная доставка до организатора: {days} дней после стопа</p>
        )}
      </div>
    </div>
  );
}
