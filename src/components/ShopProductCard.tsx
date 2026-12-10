import Link from "next/link";
import type { ShopProduct } from "@/lib/shop-catalog";
import { formatMoney } from "@/lib/format";
import AddToCartButton from "./AddToCartButton";

export default function ShopProductCard({ p }: { p: ShopProduct }) {
  const cover = Array.isArray(p.images) && p.images[0] ? p.images[0] : null;
  const discount = p.retailPrice && p.retailPrice > p.price ? Math.round(((p.retailPrice - p.price) / p.retailPrice) * 100) : null;
  const canBuy = p.campaignStatus === "open" || p.campaignStatus === "goal_reached";
  const firstVariant = p.variants?.[0] ?? "";

  return (
    <article className="card group relative flex min-w-0 flex-col overflow-hidden transition hover:border-olive">
      <Link href={`/product/${p.id}`} className="relative block aspect-square overflow-hidden bg-beige">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt={p.title} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
        ) : (
          <div className="grid h-full w-full place-items-center bg-gradient-to-br from-beige to-milk">
            <span className="serif text-3xl text-olive/40">{p.title.slice(0, 1)}</span>
          </div>
        )}
        {discount && (
          <span className="absolute left-2 top-2 rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-bold text-white">−{discount}%</span>
        )}
        {p.images.length > 1 && (
          <span className="absolute bottom-2 right-2 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-medium">{p.images.length} фото</span>
        )}
      </Link>
      <div className="flex flex-1 flex-col p-3">
        {p.categoryName && (
          <p className="truncate text-[11px] uppercase tracking-wide text-muted">
            {p.categoryName}
            {p.subcategoryName ? ` › ${p.subcategoryName}` : ""}
          </p>
        )}
        <h3 className="mt-1 line-clamp-2 text-sm font-medium leading-snug">
          <Link href={`/product/${p.id}`} className="hover:text-olive">
            {p.title}
          </Link>
        </h3>
        <div className="mt-2 flex flex-wrap items-baseline gap-1.5">
          <span className="text-base font-bold">{formatMoney(p.price)}</span>
          {p.retailPrice && p.retailPrice > p.price && <span className="text-xs text-muted line-through">{formatMoney(p.retailPrice)}</span>}
        </div>
        <p className="mt-0.5 text-[11px] text-muted">Цена уже включает комиссию организатора</p>
        <div className="mt-auto pt-3">
          {canBuy ? (
            <AddToCartButton
              itemId={p.id}
              campaignId={p.campaignId}
              campaignSlug={p.campaignSlug}
              title={p.title}
              variant={firstVariant}
              price={p.price}
              image={cover}
              weightGrams={p.weightGrams ?? 0}
              className="btn btn-primary !min-h-9 w-full !px-3 text-sm"
            />
          ) : (
            <Link href={`/product/${p.id}`} className="btn btn-outline !min-h-9 w-full !px-3 text-sm">
              Подробнее
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
