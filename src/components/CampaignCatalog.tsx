import Link from "next/link";
import type { CampaignItem, CampaignSection } from "@/db/schema";
import { groupBySection } from "@/lib/catalog";
import { formatMoney } from "@/lib/format";

/** Каталог товаров одной закупки на странице закупки */
export default function CampaignCatalog({ slug, items, sections, canJoin }: { slug: string; items: CampaignItem[]; sections: CampaignSection[]; canJoin: boolean }) {
  if (!items.length) return null;
  const groups = groupBySection(sections, items);
  return (
    <section id="catalog" className="mt-12">
      <h2 className="text-2xl">Товары закупки</h2>
      <p className="mt-1 text-sm text-muted">Выберите нужные позиции и количество — все они войдут в один заказ.</p>
      {groups.length > 1 && (
        <nav className="mt-4 flex flex-wrap gap-2" aria-label="Подкатегории">
          {groups.map((g) => (
            <a key={g.section?.id ?? "none"} href={`#sec-${g.section?.id ?? "none"}`} className="badge badge-outline hover:border-olive">{g.section?.name ?? "Другое"}</a>
          ))}
        </nav>
      )}
      {groups.map((g) => (
        <div key={g.section?.id ?? "none"} id={`sec-${g.section?.id ?? "none"}`} className="mt-6 scroll-mt-24">
          {groups.length > 1 && <h3 className="text-xl">{g.section?.name ?? "Другое"}</h3>}
          <div className="mt-3 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {g.items.map((it) => {
          const saving = it.retailPrice && it.retailPrice > it.price ? it.retailPrice - it.price : null;
          return (
            <article key={it.id} className="card flex flex-col overflow-hidden">
              <div className="aspect-[4/3] bg-beige">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={it.images[0] || "/images/hero-mobile.jpg"} alt={it.title} loading="lazy" className="h-full w-full object-cover" />
              </div>
              <div className="flex flex-1 flex-col p-4">
                <h3 className="text-base leading-snug">{it.title}</h3>
                {it.description && <p className="mt-1 line-clamp-5 whitespace-pre-line text-sm text-muted">{it.description}</p>}
                {it.variants.length > 0 && (
                  <p className="mt-2 text-xs text-muted">
                    {it.variantLabel}: {it.variants.join(", ")}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap items-baseline gap-2">
                  <span className="text-lg font-semibold">{formatMoney(it.price)}</span>
                  {it.retailPrice && it.retailPrice > it.price && <span className="text-sm text-muted line-through">{formatMoney(it.retailPrice)}</span>}
                  {saving && <span className="badge">−{formatMoney(saving)}</span>}
                </div>
                <div className="mt-auto pt-4">
                  {canJoin ? (
                    <Link href={`/checkout/${slug}?item=${it.id}`} className="btn btn-outline btn-sm w-full">Выбрать</Link>
                  ) : (
                    <span className="btn btn-outline btn-sm btn-disabled w-full">Сбор недоступен</span>
                  )}
                </div>
              </div>
            </article>
          );
        })}
          </div>
        </div>
      ))}
    </section>
  );
}
