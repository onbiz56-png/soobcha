import Link from "next/link";
import { getUser } from "@/lib/auth";
import { listPublicCampaigns } from "@/lib/campaigns";
import { getCbrRatesWithMarkup } from "@/lib/cbr";
import { getActiveBanners, getCategories, getFavIds } from "@/lib/queries";
import { listShopProducts } from "@/lib/shop-catalog";
import CampaignCard from "@/components/CampaignCard";
import HeroBanner from "@/components/HeroBanner";
import ShopProductCard from "@/components/ShopProductCard";

export const dynamic = "force-dynamic";

const steps = [
  { n: "1", t: "Выберите товары", d: "Каталог как в магазине: категории, фильтры, цены уже с комиссией 10%." },
  { n: "2", t: "Добавьте в корзину", d: "Общая корзина на весь магазин. Деньги сейчас не списываются." },
  { n: "3", t: "Дождитесь стопа", d: "Стоп — при наборе 15 кг. Доставка до организатора — 35 дней после стопа." },
  { n: "4", t: "Оплатите и получите", d: "После стопа пришлём реквизиты. Самовывоз, пункт выдачи, почта или ТК." },
];

const list1ColStyle = {
  display: "flex",
  flexDirection: "column" as const,
  gap: "0.75rem",
};

export default async function HomePage() {
  const user = await getUser();
  const now = new Date().toISOString();
  const [banners, cats, open, favs, rates, shopProducts] = await Promise.all([
    getActiveBanners(),
    getCategories(),
    listPublicCampaigns({ status: "open", sort: "new", limit: 3 }),
    getFavIds(user?.id),
    getCbrRatesWithMarkup(),
    listShopProducts({ sort: "popular", limit: 8 }),
  ]);
  const card = (v: (typeof open)[number]) => <CampaignCard key={v.c.id} v={v} serverNow={now} isFav={favs.has(v.c.id)} loggedIn={!!user} />;

  return (
    <>
      <div className="container-x flex justify-end pt-2 pb-1">
        <span className="text-[11px] text-muted">
          Курс ЦБ +3%: 1 ¥ = {rates.cny.toFixed(2)} ₽ · 1 $ = {rates.usd.toFixed(2)} ₽
        </span>
      </div>

      {banners[0] && <HeroBanner banner={banners[0]} />}

      <section className="container-x mt-12">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h2 className="text-3xl">Товары</h2>
            <p className="mt-1 text-sm text-muted">Цена уже включает комиссию организатора 10%</p>
          </div>
          <Link href="/catalog" className="text-sm font-semibold text-olive hover:underline">
            Весь каталог →
          </Link>
        </div>
        {shopProducts.length ? (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
            {shopProducts.map((p) => (
              <ShopProductCard key={p.id} p={p} />
            ))}
          </div>
        ) : (
          <p className="card p-8 text-center text-muted">Сейчас нет товаров в продаже. Загляните позже — мы готовим новые.</p>
        )}
      </section>

      <section className="container-x mt-16">
        <div className="mb-6 flex items-end justify-between">
          <h2 className="text-3xl">Сейчас собираем</h2>
          <Link href="/campaigns" className="text-sm font-semibold text-olive hover:underline">
            Все закупки →
          </Link>
        </div>
        {open.length ? (
          <div style={list1ColStyle}>{open.map(card)}</div>
        ) : (
          <p className="card p-8 text-center text-muted">Сейчас нет открытых закупок. Загляните позже — мы готовим новые.</p>
        )}
      </section>

      <section className="container-x mt-16">
        <h2 className="mb-6 text-3xl">Категории</h2>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
          {cats.map((c) => (
            <Link key={c.id} href={`/catalog?category=${c.slug}`} className="group relative block aspect-[4/5] overflow-hidden rounded-2xl bg-beige">
              {c.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.image} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-ink/60 to-transparent" />
              <div className="absolute bottom-0 p-4 text-white">
                <h3 className="text-lg leading-tight">{c.name}</h3>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-20 bg-beige/50 py-14">
        <div className="container-x">
          <h2 className="text-3xl">Как это работает</h2>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((s) => (
              <div key={s.n}>
                <span className="serif grid h-10 w-10 place-items-center rounded-full border border-olive text-olive">{s.n}</span>
                <h3 className="mt-4 text-lg">{s.t}</h3>
                <p className="mt-1 text-sm text-muted">{s.d}</p>
              </div>
            ))}
          </div>
          <Link href="/how-it-works" className="btn btn-outline mt-8">
            Подробнее
          </Link>
        </div>
      </section>

      <section className="container-x mt-16 grid gap-6 md:grid-cols-3">
        {[
          { t: "Доставка", d: "Самовывоз, пункты выдачи, Почта России и транспортные компании.", h: "/delivery" },
          { t: "Оплата", d: "Платим только после стопа по весу. Если стоп не набран — деньги не списываются.", h: "/payment" },
          { t: "Надёжность", d: "Работаем с проверенными поставщиками и сообщаем о каждом этапе заказа.", h: "/faq" },
        ].map((b) => (
          <Link key={b.t} href={b.h} className="card p-6 transition hover:border-olive">
            <h3 className="text-xl">{b.t}</h3>
            <p className="mt-2 text-sm text-muted">{b.d}</p>
          </Link>
        ))}
      </section>
    </>
  );
}
