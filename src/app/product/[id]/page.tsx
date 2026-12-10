import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getUser } from "@/lib/auth";
import { getCampaignBySlug } from "@/lib/campaigns";
import { getDefaultCampaignTerms, resolveCampaignTerms } from "@/lib/catalog";
import { pathTo } from "@/lib/category-tree";
import { DELIVERY_METHODS, type CampaignStatus } from "@/lib/constants";
import { formatShortDate, formatWeight } from "@/lib/format";
import { getCategories } from "@/lib/queries";
import { getShopProductById } from "@/lib/shop-catalog";
import { getCampaignForecast } from "@/lib/shop-forecast";
import { getShopSettings } from "@/lib/shop-settings";
import { CAMPAIGN_STATUSES } from "@/lib/constants";
import Gallery from "@/components/Gallery";
import ProductPurchase from "@/components/ProductPurchase";
import ProgressBar from "@/components/ProgressBar";
import RichText from "@/components/RichText";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const p = await getShopProductById(Number((await params).id));
  if (!p) return {};
  return { title: p.title, description: p.description.slice(0, 160) || p.title };
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await getShopProductById(Number(id));
  if (!p) notFound();
  const user = await getUser();
  const [v, allCats, defaultTerms, shop, fc] = await Promise.all([
    getCampaignBySlug(p.campaignSlug),
    getCategories(),
    getDefaultCampaignTerms(),
    getShopSettings(),
    getCampaignForecast(p.campaignId),
  ]);
  if (!v) notFound();
  const { c } = v;
  const terms = resolveCampaignTerms(c, defaultTerms);
  const canBuy = v.canJoin;
  const catPath = pathTo(allCats, p.subcategoryId ?? p.categoryId);
  const f = fc?.forecast;

  return (
    <div className="container-x pt-6">
      <nav className="mb-4 text-sm text-muted">
        <Link href="/catalog" className="hover:text-olive">
          Каталог
        </Link>
        {catPath.map((k) => (
          <span key={k.id}>
            {" / "}
            <Link href={`/catalog?category=${k.slug}`} className="hover:text-olive">
              {k.name}
            </Link>
          </span>
        ))}
        <span> / {p.title}</span>
      </nav>

      <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
        <Gallery images={p.images} alt={p.title} />

        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="badge badge-olive">{CAMPAIGN_STATUSES[c.status as CampaignStatus]}</span>
            <Link href={`/campaigns/${c.slug}`} className="text-sm text-olive hover:underline">
              {v.displayTitle}
            </Link>
          </div>
          <h1 className="mt-3 text-3xl leading-tight md:text-4xl">{p.title}</h1>
          {p.description && <RichText text={p.description} className="mt-2 text-muted" />}

          <div className="card mt-5 space-y-3 p-5">
            <ProgressBar percent={v.percent} reached={v.goalReached} />
            <div className="flex flex-wrap justify-between gap-2 text-sm">
              <span className="font-semibold">{v.progressText}</span>
              <span className="text-muted">{v.remainingText}</span>
            </div>
            <div className="border-t border-line pt-3 text-sm">
              {f?.reached ? (
                <p>
                  <span className="text-muted">Стоп собран! </span>
                  <span className="font-medium">Ориентировочная доставка до организатора: {f.deliveryDate ? formatShortDate(f.deliveryDate) : `${shop.deliveryDays} дней`}</span>
                </p>
              ) : f?.hasForecast && f.stopDate && f.deliveryDate ? (
                <>
                  <p>
                    <span className="text-muted">Стоп ориентировочно: </span>
                    <span className="font-medium">{formatShortDate(f.stopDate)} (при текущей скорости)</span>
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    Ориентировочная доставка до организатора: {formatShortDate(f.deliveryDate)} (стоп + {shop.deliveryDays} дней)
                  </p>
                </>
              ) : (
                <>
                  <p>
                    <span className="text-muted">Стоп — при наборе </span>
                    <span className="font-medium">{formatWeight(f?.targetGrams ?? Math.round(shop.minWeightKg * 1000))}</span>
                  </p>
                  <p className="mt-1 text-xs text-muted">Ориентировочная доставка до организатора: {shop.deliveryDays} дней после стопа</p>
                </>
              )}
            </div>
            {p.weightGrams > 0 && (
              <p className="text-xs text-muted">
                Вес товара: {formatWeight(p.weightGrams)} · В корзине: {formatWeight((p.weightGrams ?? 0) * 1)} за 1 шт.
              </p>
            )}
          </div>

          <div className="mt-5">
            <ProductPurchase item={p} campaignId={p.campaignId} campaignSlug={p.campaignSlug} canBuy={canBuy} />
          </div>
          {user && (
            <p className="mt-3 text-xs text-muted">
              Заказ оформится в личном кабинете: <Link href="/account/orders" className="text-olive hover:underline">Мои заказы</Link>
            </p>
          )}
        </div>
      </div>

      <div className="mt-12 grid gap-10 lg:grid-cols-[1.2fr_1fr] lg:gap-12">
        <div className="space-y-10">
          {c.description && (
            <section>
              <h2 className="text-2xl">Описание закупки</h2>
              <RichText text={c.description} className="mt-4" />
            </section>
          )}
          {c.specs.length > 0 && (
            <section>
              <h2 className="text-2xl">Характеристики закупки</h2>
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
                {terms.faq.map((faq) => (
                  <details key={faq.q} className="py-4">
                    <summary className="flex justify-between gap-4 font-semibold">
                      {faq.q}
                      <span className="text-olive">+</span>
                    </summary>
                    <RichText text={faq.a} compact className="mt-2 text-sm text-muted" />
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
              <li>
                <span className="text-muted">Оплата в 2 этапа: </span>сначала товар после стопа (реквизиты придут в личный кабинет и мессенджер), затем доставка по счёту — в течение 7 дней.
              </li>
              {terms.refundRules && (
                <li>
                  <span className="text-muted">Отмена и возврат:</span>
                  <RichText text={terms.refundRules} compact className="mt-1" />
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
