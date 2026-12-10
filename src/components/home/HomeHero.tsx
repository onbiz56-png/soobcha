import Link from "next/link";
import type { Banner } from "@/db/schema";

type Props = {
  banner: Banner | null;
  commissionPercent: number;
  minKg: number;
  deliveryDays: number;
};

/** Верхний блок главной: оффер + 3 причины покупать (комиссия, оплата в 2 этапа, доставка) */
export default function HomeHero({ banner, commissionPercent, minKg, deliveryDays }: Props) {
  const title = banner?.title || "Покупаем вместе — платим как за опт";
  const subtitle =
    banner?.subtitle ||
    "Собираем заказы на весь магазин: чем больше вес, тем быстрее стоп и отправка поставщику. Цены уже с комиссией организатора — без сюрпризов на оформлении.";
  const image = banner?.imageDesktop || banner?.imageMobile || "";
  const imageMobile = banner?.imageMobile || image;

  const trust = [
    { t: `Комиссия ${commissionPercent}% уже в цене`, d: "Что видите на карточке — то и платите. Никаких доплат при оформлении." },
    { t: "Оплата в 2 этапа", d: "Сначала за товар — после стопа. Затем за доставку: счёт выставляем после стопа, оплатить нужно в течение 7 дней." },
    { t: `Доставка ${deliveryDays} дней после стопа`, d: "Ориентировочная доставка до организатора, дальше — выдача в вашем городе." },
  ];

  return (
    <section className="container-x pt-4 md:pt-6">
      <div className="relative overflow-hidden rounded-3xl bg-olive text-white">
        {banner && (
          <picture>
            <source media="(min-width: 900px)" srcSet={image} />
            <img src={imageMobile} alt="" className="absolute inset-0 h-full w-full object-cover opacity-30 md:opacity-25" />
          </picture>
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-olive/95 via-olive/80 to-olive/70 md:bg-gradient-to-r md:from-olive/95 md:via-olive/80 md:to-olive/40" />

        <div className="relative px-6 py-10 md:px-12 md:py-16">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-white/90">
            Совместные закупки от поставщиков
          </span>
          <h1 className="mt-4 max-w-2xl text-[2rem] leading-tight text-white md:text-5xl">{title}</h1>
          <p className="mt-4 max-w-xl text-sm text-white/85 md:text-base">{subtitle}</p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link href="/catalog" className="btn btn-light">
              Смотреть каталог
            </Link>
            <Link href="/campaigns" className="btn border border-white/50 text-white hover:bg-white/10">
              В процессе
            </Link>
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {trust.map((b) => (
          <div key={b.t} className="card flex items-start gap-3 p-4">
            <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-beige text-sm font-bold text-olive">
              ✓
            </span>
            <div>
              <p className="text-sm font-semibold leading-snug">{b.t}</p>
              <p className="mt-1 text-[12px] leading-snug text-muted">{b.d}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
