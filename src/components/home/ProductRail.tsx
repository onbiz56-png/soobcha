import Link from "next/link";
import type { ShopProduct } from "@/lib/shop-catalog";
import ShopProductCard from "@/components/ShopProductCard";

type Props = {
  title: string;
  subtitle?: string;
  href: string;
  hrefLabel?: string;
  products: ShopProduct[];
};

/** Горизонтальная лента товаров (скидки, новинки) */
export default function ProductRail({ title, subtitle, href, hrefLabel = "Смотреть все", products }: Props) {
  if (!products.length) return null;
  return (
    <section className="container-x mt-12">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-3xl">{title}</h2>
          {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
        </div>
        <Link href={href} className="text-sm font-semibold text-olive hover:underline">
          {hrefLabel} →
        </Link>
      </div>

      <div className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2">
        {products.map((p) => (
          <div key={p.id} className="w-[168px] shrink-0 snap-start sm:w-[196px]">
            <ShopProductCard p={p} />
          </div>
        ))}
      </div>
    </section>
  );
}
