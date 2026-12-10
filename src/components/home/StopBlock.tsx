import Link from "next/link";
import { formatShortDate, formatWeight } from "@/lib/format";

type Props = {
  slug: string;
  title: string;
  collectedGrams: number;
  targetGrams: number;
  hasForecast: boolean;
  stopDate: Date | null;
  deliveryDate: Date | null;
  reached: boolean;
  velocityPerDay: number;
  itemsCount: number;
  deliveryDays: number;
};

const statBox = "rounded-2xl border border-white/70 bg-white/55 px-4 py-3 backdrop-blur-md";

/** Блок «В процессе»: прогресс по весу, остаток до стопа и прогноз доставки */
export default function StopBlock({
  slug,
  title,
  collectedGrams,
  targetGrams,
  hasForecast,
  stopDate,
  deliveryDate,
  reached,
  velocityPerDay,
  itemsCount,
  deliveryDays,
}: Props) {
  const target = Math.max(1, targetGrams);
  const percent = Math.min(100, Math.round((collectedGrams / target) * 100));
  const left = Math.max(0, target - collectedGrams);
  const velocityKg = velocityPerDay / 1000;

  return (
    <section className="container-x mt-14">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-3xl">В процессе</h2>
          <p className="mt-1 text-sm text-muted">
            Закупка закрывается, когда наберём {formatWeight(target)}. Оплата в 2 этапа: сначала товар, затем доставка по счёту (7 дней на оплату).
          </p>
        </div>
        <Link href={`/campaigns/${slug}`} className="btn btn-outline btn-sm">
          Страница закупки →
        </Link>
      </div>

      <div className="card overflow-hidden">
        <div className="grid gap-0 md:grid-cols-[1.15fr_1fr]">
          <div className="p-5 md:p-7">
            <div className="flex items-center gap-2">
              <span className="badge badge-olive">{reached ? "Стоп собран" : "Идёт сбор"}</span>
              <span className="text-xs text-muted">{itemsCount > 0 ? `товаров в закупке: ${itemsCount}` : "каталог пополняется"}</span>
            </div>
            <h3 className="mt-3 text-2xl leading-snug">{title}</h3>

            <div className="mt-5">
              <div className="flex items-baseline justify-between text-sm">
                <span className="font-semibold">{formatWeight(collectedGrams)}</span>
                <span className="text-muted">из {formatWeight(target)}</span>
              </div>
              <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-white/60 shadow-[inset_0_1px_3px_rgba(29,29,31,0.08)]" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
                <div className="gradient-progress h-full rounded-full transition-all" style={{ width: `${Math.max(percent, 3)}%` }} />
              </div>
              <p className="mt-2 text-sm text-muted">
                {reached ? "Цель по весу набрана — готовим отправку поставщику." : `Осталось ${formatWeight(left)} до стопа.`}
              </p>
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link href={`/campaigns/${slug}`} className="btn btn-primary">
                Смотреть товары закупки
              </Link>
              <Link href="/catalog" className="btn btn-outline">
                Весь каталог
              </Link>
            </div>
          </div>

          <div className="border-t border-white/60 bg-white/30 p-5 backdrop-blur-md md:border-l md:border-t-0 md:p-7">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Прогноз</p>
            <div className="mt-3 space-y-2.5">
              <div className={statBox}>
                <p className="text-[11px] uppercase tracking-wide text-muted">Стоп</p>
                <p className="text-sm font-semibold">
                  {reached
                    ? "Уже набран"
                    : hasForecast && stopDate
                      ? `ориентировочно ${formatShortDate(stopDate)}`
                      : `когда наберём ${formatWeight(target)}`}
                </p>
              </div>
              <div className={statBox}>
                <p className="text-[11px] uppercase tracking-wide text-muted">Доставка до организатора</p>
                <p className="text-sm font-semibold">
                  {deliveryDate ? `ориентировочно ${formatShortDate(deliveryDate)}` : `${deliveryDays} дней после стопа`}
                </p>
                <p className="mt-1 text-[11px] text-muted">Ориентировочная доставка до организатора</p>
              </div>
              <div className={statBox}>
                <p className="text-[11px] uppercase tracking-wide text-muted">Скорость сбора</p>
                <p className="text-sm font-semibold">
                  {velocityPerDay > 0 ? `${velocityKg.toFixed(2)} кг/день за 7 дней` : "данных пока мало"}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
