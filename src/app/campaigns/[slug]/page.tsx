import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getUser, isStaff } from "@/lib/auth";
import { getCampaignBySlug } from "@/lib/campaigns";
import { getBrandContext } from "@/lib/brands";
import { getCampaignItems, getCampaignSections, getDefaultCampaignTerms, resolveCampaignTerms } from "@/lib/catalog";
import { pathTo } from "@/lib/category-tree";
import { CAMPAIGN_STATUSES, DELIVERY_METHODS, type CampaignStatus } from "@/lib/constants";
import { formatDate, formatShortDate, formatWeight, priceFrom } from "@/lib/format";
import { getCampaignForecast } from "@/lib/shop-forecast";
import { getShopSettings } from "@/lib/shop-settings";
import { getCategories, getFavIds } from "@/lib/queries";
import { serializeJsonLd } from "@/lib/json-ld";
import CampaignCatalog from "@/components/CampaignCatalog";
import Countdown from "@/components/Countdown";
import RichText from "@/components/RichText";
import FavoriteButton from "@/components/FavoriteButton";
import Gallery from "@/components/Gallery";
import ProgressBar from "@/components/ProgressBar";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const v = await getCampaignBySlug((await params).slug);
  if (!v || v.c.status === "draft") return {};
  return {
    title: v.displayTitle,
    description: v.c.shortDescription || v.c.description.slice(0, 160),
    openGraph: { title: v.displayTitle, images: v.c.images[0] ? [v.c.images[0]] : undefined },
  };
}

export default async function CampaignPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [v, user] = await Promise.all([getCampaignBySlug(slug), getUser()]);
  const canPreviewDraft = user?.role === "admin" || (user?.role === "organizer" && v?.c.organizerId === user.id);
  if (!v || (v.c.status === "draft" && !canPreviewDraft)) notFound();
  const { c } = v;
  const [favs, items, sections, allCats, brandCtx, defaultTerms, shop, fc] = await Promise.all([
    getFavIds(user?.id),
    getCampaignItems(c.id),
    getCampaignSections(c.id),
    getCategories(),
    getBrandContext(c.brandId, c.brandCategoryId),
    getDefaultCampaignTerms(),
    getShopSettings(),
    getCampaignForecast(c.id),
  ]);

  // П. 3: Итоговые условия (индивидуальные или общие из настроек)
  const terms = resolveCampaignTerms(c, defaultTerms);

  const catPath = pathTo(allCats, c.categoryId);
  const now = new Date().toISOString();
  const scheduled = c.status === "scheduled";
  const ended = !v.canJoin && !scheduled;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: v.displayTitle,
    image: c.images,
    description: c.shortDescription,
    brand: c.brand ? { "@type": "Brand", name: c.brand } : undefined,
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "RUB",
      lowPrice: v.items.min,
      highPrice: v.items.max,
      offerCount: v.items.count,
      availability: v.canJoin ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };

  return (
    <div className="container-x pt-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <nav className="mb-4 text-sm text-muted">
        <Link href="/catalog" className="hover:text-olive">Каталог</Link>
        {catPath.map((k) => (
          <span key={k.id}>
            {" / "}
            <Link href={`/category/${k.slug}`} className="hover:text-olive">{k.name}</Link>
          </span>
        ))}
        {brandCtx && (
          <>
            {" · "}
            <Link href={`/brands/${brandCtx.brand.slug}`} className="hover:text-olive">{brandCtx.brand.name}</Link>
            {brandCtx.path.map((k) => (
              <span key={k.id}>
                {" / "}
                <Link href={`/brands/${brandCtx.brand.slug}?cat=${k.id}`} className="hover:text-olive">{k.name}</Link>
              </span>
            ))}
          </>
        )}
      </nav>
      {c.status === "draft" && <p className="mb-4 rounded-xl bg-beige px-4 py-3 text-sm">Черновик — виден администратору и организатору закупки.</p>}

      <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:gap-12">
        <Gallery images={c.images} alt={v.displayTitle} />

        <div>
          <div className="flex items-center gap-2">
            <span className="badge badge-olive">{v.pendingDecision ? "Сбор завершён" : CAMPAIGN_STATUSES[c.status as CampaignStatus]}</span>
            {c.brand && <span className="text-sm text-muted">{c.brand}</span>}
          </div>
          <h1 className="mt-3 text-3xl leading-tight md:text-4xl">{v.displayTitle}</h1>
          <RichText text={c.shortDescription} className="mt-2 text-muted" />

          {v.items.count > 0 && (
            <>
              <div className="mt-5 flex flex-wrap items-baseline gap-3">
                <span className="text-3xl font-semibold">{priceFrom(v.items.min, v.items.max)}</span>
                {v.items.count > 1 && <a href="#catalog" className="text-sm text-olive hover:underline">{v.items.count} товаров в каталоге ↓</a>}
              </div>
              <p className="mt-1 text-xs text-muted">Цены уже включают комиссию организатора {shop.commissionPercent}% и зафиксированы после оформления.</p>
            </>
          )}

          <div className="card mt-6 space-y-3 p-5">
            {!scheduled && (
              <>
                <ProgressBar percent={v.percent} reached={v.goalReached} />
                <div className="flex flex-wrap justify-between gap-2 text-sm">
                  <span className="font-semibold">{v.progressText}</span>
                  <span className="text-muted">{v.remainingText}</span>
                </div>
              </>
            )}
            <div className="flex flex-wrap justify-between gap-2 border-t border-line pt-3 text-sm">
              <span className="text-muted">{scheduled ? "Сбор начнётся" : "До окончания сбора"}</span>
              <span className="font-medium">
                {scheduled ? (
                  formatDate(c.startsAt, true)
                ) : v.msLeft > 0 && ["open", "goal_reached"].includes(c.status) ? (
                  <Countdown endsAt={c.endsAt.toISOString()} serverNow={now} />
                ) : (
                  "Сбор завершён"
                )}
              </span>
            </div>
            <p className="text-xs text-muted">Окончание сбора: {formatDate(c.endsAt, true)} (МСК)</p>
            {fc?.forecast && (
              <div className="border-t border-line pt-3 text-sm">
                {fc.forecast.reached ? (
                  <p><span className="text-muted">Стоп собран! </span><span className="font-medium">Ориентировочная доставка до организатора: {fc.forecast.deliveryDate ? formatShortDate(fc.forecast.deliveryDate) : `${shop.deliveryDays} дней`}</span></p>
                ) : fc.forecast.hasForecast && fc.forecast.stopDate && fc.forecast.deliveryDate ? (
                  <>
                    <p><span className="text-muted">Стоп ориентировочно: </span><span className="font-medium">{formatShortDate(fc.forecast.stopDate)} (при текущей скорости, собрано {formatWeight(fc.forecast.collectedGrams)} из {formatWeight(fc.forecast.targetGrams)})</span></p>
                    <p className="mt-1 text-xs text-muted">Ориентировочная доставка до организатора: {formatShortDate(fc.forecast.deliveryDate)} (стоп + {shop.deliveryDays} дней)</p>
                  </>
                ) : (
                  <>
                    <p><span className="text-muted">Стоп — при наборе </span><span className="font-medium">{formatWeight(fc.forecast.targetGrams)}</span></p>
                    <p className="mt-1 text-xs text-muted">Ориентировочная доставка до организатора: {shop.deliveryDays} дней после стопа</p>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="mt-5 flex gap-3">
            {v.canJoin ? (
              <Link href="/checkout" className="btn btn-primary flex-1">
                {v.goalReached ? "Стоп собран — присоединиться" : "Перейти в корзину"}
              </Link>
            ) : scheduled ? (
              <span className="btn btn-outline btn-disabled flex-1">Сбор ещё не начался</span>
            ) : (
              <span className="btn btn-outline btn-disabled flex-1">{ended ? "Сбор завершён" : "Недоступно"}</span>
            )}
            <FavoriteButton campaignId={c.id} initial={favs.has(c.id)} loggedIn={!!user} large />
          </div>
          {ended && (
            <p className="mt-3 text-sm text-muted">
              Хотите участвовать в следующей закупке?{" "}
              <Link href="/campaigns" className="font-semibold text-olive hover:underline">Посмотреть открытые закупки</Link>
            </p>
          )}
          {isStaff(user) && (
            <Link href={`/admin/campaigns/${c.id}`} className="mt-3 inline-block text-sm text-olive hover:underline">Управление закупкой →</Link>
          )}
        </div>
      </div>

      <CampaignCatalog slug={c.slug} campaignId={c.id} items={items} sections={sections} canJoin={v.canJoin} />

      <div className="mt-12 grid gap-10 lg:grid-cols-[1.2fr_1fr] lg:gap-12">
        <div className="space-y-10">
          {c.description && (
            <section>
              <h2 className="text-2xl">Описание</h2>
              <RichText text={c.description} className="mt-4" />
            </section>
          )}
          {c.specs.length > 0 && (
            <section>
              <h2 className="text-2xl">Характеристики</h2>
              <dl className="mt-4 divide-y divide-line border-y border-line">
                {c.specs.map((s) => (
                  <div key={s.name} className="flex justify-between gap-4 py-3 text-sm">
                    <dt className="text-muted">{s.name}</dt>
                    <dd className="text-right font-medium">{s.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          {terms.faq.length > 0 && (
            <section>
              <h2 className="text-2xl">Частые вопросы</h2>
              <div className="mt-4 divide-y divide-line border-y border-line">
                {terms.faq.map((f) => (
                  <details key={f.q} className="py-4">
                    <summary className="flex justify-between gap-4 font-semibold">{f.q}<span className="text-olive">+</span></summary>
                    <RichText text={f.a} compact className="mt-2 text-sm text-muted" />
                  </details>
                ))}
              </div>
            </section>
          )}
        </div>
        <aside className="space-y-6">
          <section className="card p-5">
            <h3 className="text-lg">Условия</h3>
            <ul className="mt-3 space-y-3 text-sm">
              <li>
                <span className="text-muted">Способы получения: </span>
                {terms.deliveryMethods.map((m) => DELIVERY_METHODS[m as keyof typeof DELIVERY_METHODS] ?? m).join(", ")}
              </li>
              {terms.deliveryInfo && (
                <li>
                  <span className="text-muted">Доставка:</span>
                  <RichText text={terms.deliveryInfo} compact className="mt-1" />
                </li>
              )}
              {terms.estimatedDelivery && (
                <li>
                  <span className="text-muted">Ориентировочные сроки: </span>
                  {terms.estimatedDelivery}
                </li>
              )}
              <li>
                <span className="text-muted">Оплата: </span>после набора цели закупки — по реквизитам, которые придут в личный кабинет и мессенджер.
              </li>
              {terms.refundRules && (
                <li>
                  <span className="text-muted">Отмена и возврат:</span>
                  <RichText text={terms.refundRules} compact className="mt-1" />
                </li>
              )}
              {!c.closeOnGoal && (
                <li>
                  <span className="text-muted">Приём заказов: </span>продолжается до окончания срока, даже если цель набрана.
                </li>
              )}
            </ul>
          </section>
          {terms.supplierInfo && (
            <section className="card p-5">
              <h3 className="text-lg">Об организаторе и поставщике</h3>
              <RichText text={terms.supplierInfo} compact className="mt-3 text-sm text-muted" />
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
