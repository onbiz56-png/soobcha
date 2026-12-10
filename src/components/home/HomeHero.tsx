import Link from "next/link";
import type { Banner } from "@/db/schema";

type Props = {
  banner: Banner | null;
  commissionPercent: number;
  minKg: number;
  deliveryDays: number;
};

const icons = {
  percent: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-5 w-5">
      <path d="M19 5L5 19" />
      <circle cx="7.5" cy="7.5" r="2.5" />
      <circle cx="16.5" cy="16.5" r="2.5" />
    </svg>
  ),
  card: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-5 w-5">
      <rect x="2.5" y="5" width="19" height="14" rx="3" />
      <path d="M2.5 10h19M6 15h4" />
    </svg>
  ),
  truck: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-5 w-5">
      <path d="M2 7h11v9H2zM13 10h4l4 3.5V16h-8z" />
      <circle cx="6" cy="18" r="1.8" />
      <circle cx="17.5" cy="18" r="1.8" />
    </svg>
  ),
};

/** Главный баннер: стеклянная Bento-карточка + 3 условия покупки */
export default function HomeHero({ banner, commissionPercent, minKg, deliveryDays }: Props) {
  const title = banner?.title || "Покупать вместе — выгоднее";
  const subtitle =
    banner?.subtitle ||
    "Собираем заказы на весь магазин: чем больше вес, тем быстрее стоп и отправка поставщику. Цены уже с комиссией организатора — без сюрпризов на оформлении.";
  const image = banner?.imageDesktop || banner?.imageMobile || "/images/hero-glass.jpg";
  const imageMobile = banner?.imageMobile || image;

  const trust = [
    {
      icon: icons.percent,
      t: `Комиссия ${commissionPercent}%`,
      d: "Уже в цене. Что видите на карточке — то и платите, без доплат при оформлении.",
    },
    {
      icon: icons.card,
      t: "Оплата в 2 этапа",
      d: "Сначала за товар — после стопа. Затем за доставку: счёт выставляем после стопа, оплатить в течение 7 дней.",
    },
    {
      icon: icons.truck,
      t: `Доставка ${deliveryDays} дней`,
      d: `Ориентировочно после стопа при наборе ${minKg} кг. Дальше — выдача в вашем городе.`,
    },
  ];

  return (
    <section className="container-x pt-4 md:pt-6">
      <div className="card overflow-hidden !rounded-[28px] p-0">
        <div className="grid lg:grid-cols-[1.05fr_0.95fr]">
          <div className="relative z-10 px-6 py-9 md:px-12 md:py-14">
            <span className="badge">Совместные закупки от поставщиков</span>
            <h1 className="mt-5 max-w-2xl text-[2.1rem] leading-[1.05] md:text-[3.25rem]">
              {title.split("—")[0]}
              {title.includes("—") && (
                <>
                  <br />
                  <span className="gradient-text">{title.split("—").slice(1).join("—").trim()}</span>
                </>
              )}
            </h1>
            <p className="mt-4 max-w-xl text-sm text-muted md:text-base">{subtitle}</p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link href="/catalog" className="btn btn-primary">
                Смотреть каталог
              </Link>
              <Link href="/campaigns" className="btn btn-outline">
                В процессе
              </Link>
            </div>
          </div>

          <div className="relative min-h-[220px] lg:min-h-[380px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imageMobile} alt="" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-white/60 via-transparent to-transparent lg:bg-gradient-to-r lg:from-white/75 lg:via-white/10 lg:to-transparent" />
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {trust.map((b) => (
          <div key={b.t} className="card card-hover flex items-start gap-4 p-5">
            <span className="gradient-cta grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white shadow-[0_8px_20px_rgba(0,122,255,0.26)]">
              {b.icon}
            </span>
            <div>
              <p className="text-[15px] font-bold leading-snug">{b.t}</p>
              <p className="mt-1 text-[12.5px] leading-snug text-muted">{b.d}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
