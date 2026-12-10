import Link from "next/link";
import { getUser } from "@/lib/auth";
import { listPublicCampaigns } from "@/lib/campaigns";
import { getCbrRatesWithMarkup } from "@/lib/cbr";
import { flattenTree } from "@/lib/category-tree";
import { getActiveBanners, getCategories, getFavIds } from "@/lib/queries";
import { getCampaignForecast } from "@/lib/shop-forecast";
import { getShopSettings } from "@/lib/shop-settings";
import { listShopProducts } from "@/lib/shop-catalog";
import CampaignCard from "@/components/CampaignCard";
import ShopProductCard from "@/components/ShopProductCard";
import CategoryRibbon from "@/components/home/CategoryRibbon";
import HomeHero from "@/components/home/HomeHero";
import ProductRail from "@/components/home/ProductRail";
import StopBlock from "@/components/home/StopBlock";

export const dynamic = "force-dynamic";

const steps = [
  { n: "1", t: "Выберите товары", d: "Каталог как в обычном магазине: категории, фильтры, поиск. Цена уже с комиссией организатора." },
  { n: "2", t: "Добавьте в корзину", d: "Корзина общая на весь магазин. Деньги сейчас не списываются — оформление займёт минуту." },
  { n: "3", t: "Дождитесь стопа", d: "Стоп — когда закупка наберёт нужный вес. Мы напишем, когда это произойдёт." },
  { n: "4", t: "Оплатите в 2 этапа", d: "Сначала товар — после стопа. Затем доставку: счёт приходит после стопа, оплатить нужно в течение 7 дней." },
];

const faq = [
  {
    q: "Как проходит оплата?",
    a: "В два этапа. Сначала оплачиваете товар — после стопа закупки, когда набран нужный вес. Затем доставку: счёт выставляем после стопа, оплатить его нужно в течение 7 дней. До стопа вы ничего не платите.",
  },
  {
    q: "Почему цена ниже, чем в магазине?",
    a: "Мы заказываем напрямую у поставщика и сразу большим объёмом. В цену уже входит комиссия организатора — она указана в карточке товара.",
  },
  {
    q: "Сколько ждать заказ?",
    a: "Ориентировочно 35 дней после стопа, если товар едет из-за рубежа. Точную дату сообщим, когда закупка закроется.",
  },
  {
    q: "А если закупка не наберёт вес?",
    a: "Тогда заказ не подтверждается и деньги не списываются. Мы продлеваем сбор или объединяем заказы с другими позициями.",
  },
];

export default async function HomePage() {
  const user = await getUser();
  const now = new Date().toISOString();

  const [shop, banners, cats, open, favs, rates, hits, discounted, fresh] = await Promise.all([
    getShopSettings(),
    getActiveBanners(),
    getCategories(),
    listPublicCampaigns({ status: "open", sort: "new", limit: 3 }),
    user ? getFavIds(user.id) : Promise.resolve(new Set<number>()),
    getCbrRatesWithMarkup(),
    listShopProducts({ sort: "popular", limit: 12 }),
    listShopProducts({ hasDiscount: "1", sort: "discount", limit: 10 }),
    listShopProducts({ sort: "new", limit: 10 }),
  ]);

  const main = open[0];
  const forecast = main ? await getCampaignForecast(main.c.id) : null;
  const roots = flattenTree(cats)
    .filter((c) => c.depth === 0)
    .slice(0, 14);

  return (
    <>
      <HomeHero banner={banners[0] ?? null} commissionPercent={shop.commissionPercent} minKg={shop.minWeightKg} deliveryDays={shop.deliveryDays} />

      <CategoryRibbon
        title="Категории"
        subtitle="Выберите раздел — внутри подкатегории и фильтры по цене и бренду"
        href="/catalog"
        items={roots.map((c) => ({ id: c.id, slug: c.slug, name: c.name, image: c.image }))}
      />

      {main && forecast ? (
        <>
          <StopBlock
            slug={main.c.slug}
            title={main.displayTitle}
            collectedGrams={forecast.forecast.collectedGrams}
            targetGrams={forecast.forecast.targetGrams}
            hasForecast={forecast.forecast.hasForecast}
            stopDate={forecast.forecast.stopDate}
            deliveryDate={forecast.forecast.deliveryDate}
            reached={forecast.forecast.reached}
            velocityPerDay={forecast.forecast.velocityPerDay}
            itemsCount={main.items.count}
            deliveryDays={forecast.deliveryDays}
          />
          {open.length > 1 && (
            <section className="container-x mt-6">
              <div className="grid gap-4 md:grid-cols-2">
                {open.slice(1).map((v) => (
                  <CampaignCard key={v.c.id} v={v} serverNow={now} isFav={favs.has(v.c.id)} loggedIn={!!user} />
                ))}
              </div>
            </section>
          )}
        </>
      ) : (
        <section className="container-x mt-12">
          <div className="card p-8 text-center md:p-12">
            <h2 className="text-2xl">Скоро новая закупка</h2>
            <p className="mt-2 text-sm text-muted">Сейчас открытого сбора нет — товары из каталога можно добавить в корзину, мы сообщим о старте.</p>
            <Link href="/catalog" className="btn btn-primary mt-5">
              Открыть каталог
            </Link>
          </div>
        </section>
      )}

      <section className="container-x mt-14">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-3xl">Хиты продаж</h2>
            <p className="mt-1 text-sm text-muted">Самые популярные товары магазина. Цена уже включает комиссию организатора {shop.commissionPercent}%</p>
          </div>
          <Link href="/catalog?sort=popular" className="text-sm font-semibold text-olive hover:underline">
            Весь каталог →
          </Link>
        </div>
        {hits.length ? (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {hits.map((p) => (
              <ShopProductCard key={p.id} p={p} />
            ))}
          </div>
        ) : (
          <p className="card p-8 text-center text-muted">Сейчас нет товаров в продаже. Загляните позже — мы готовим новые.</p>
        )}
      </section>

      <ProductRail
        title="Со скидкой"
        subtitle="Цена ниже розничной — разница уже посчитана за вас"
        href="/catalog?hasDiscount=1&sort=discount"
        products={discounted}
      />

      <ProductRail title="Новинки" subtitle="Только что появились в каталоге" href="/catalog?sort=new" products={fresh} />

      <section className="container-x mt-14">
        <div className="card !rounded-[32px] p-6 md:p-12">
          <h2 className="text-3xl">Как это работает</h2>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Никаких предоплат и подписок: выбираете товары, мы собираем заказ на всех и отправляем поставщику. Платите в 2 этапа — товар после стопа, доставку по счёту.
          </p>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((s) => (
              <div key={s.n}>
                <span className="gradient-cta grid h-10 w-10 place-items-center rounded-2xl text-sm font-bold text-white shadow-[0_8px_20px_rgba(0,122,255,0.24)]">{s.n}</span>
                <h3 className="mt-4 text-lg">{s.t}</h3>
                <p className="mt-1 text-sm text-muted">{s.d}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/catalog" className="btn btn-primary">
              Начать покупки
            </Link>
            <Link href="/how-it-works" className="btn btn-outline">
              Подробнее
            </Link>
          </div>
        </div>
      </section>

      <section className="container-x mt-14 grid gap-8 lg:grid-cols-[1fr_1.1fr]">
        <div>
          <h2 className="text-3xl">Частые вопросы</h2>
          <p className="mt-2 text-sm text-muted">Коротко о деньгах, сроках и доставке.</p>
          <div className="mt-6 grid gap-3">
            {[
              { t: "Доставка", d: "Самовывоз, пункты выдачи, Почта России и транспортные компании.", h: "/delivery" },
              { t: "Оплата в 2 этапа", d: "Сначала за товар после стопа, затем за доставку по счёту — в течение 7 дней.", h: "/payment" },
              { t: "Надёжность", d: "Проверенные поставщики и статус на каждом этапе заказа.", h: "/faq" },
            ].map((b) => (
              <Link key={b.t} href={b.h} className="card card-hover flex items-center justify-between gap-3 p-4">
                <div>
                  <h3 className="text-base font-semibold">{b.t}</h3>
                  <p className="mt-0.5 text-sm text-muted">{b.d}</p>
                </div>
                <span className="text-olive">→</span>
              </Link>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          {faq.map((f) => (
            <details key={f.q} className="card p-4 transition hover:border-white">
              <summary className="cursor-pointer text-sm font-semibold">{f.q}</summary>
              <p className="mt-2 text-sm text-muted">{f.a}</p>
            </details>
          ))}
          <p className="pt-2 text-right text-[11px] text-muted">
            Курс ЦБ +3%: 1 ¥ = {rates.cny.toFixed(2)} ₽ · 1 $ = {rates.usd.toFixed(2)} ₽
          </p>
        </div>
      </section>
    </>
  );
}
