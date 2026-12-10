import Link from "next/link";
import { resolveCategoryImage } from "@/lib/category-art";

type Props = {
  title: string;
  subtitle?: string;
  href: string;
  items: { id: number; slug?: string; name: string; image?: string | null }[];
};

/** Горизонтальная лента категорий (корневые категории дерева) */
export default function CategoryRibbon({ title, subtitle, href, items }: Props) {
  if (!items.length) return null;
  return (
    <section className="container-x mt-12">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-3xl">{title}</h2>
          {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
        </div>
        <Link href={href} className="text-sm font-semibold text-olive hover:underline">
          Все категории →
        </Link>
      </div>

      <div className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2">
        {items.map((c) => {
          const image = resolveCategoryImage(c.image, c.name, c.slug);
          return (
            <Link
              key={c.id}
              href={`/catalog?category=${c.slug ?? ""}`}
              className="group w-[104px] shrink-0 snap-start text-center sm:w-[124px]"
            >
              <div className="relative aspect-square overflow-hidden rounded-[20px] border border-white/70 bg-beige/70 ring-glass glow-soft transition duration-300">
                {image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={image} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
                ) : (
                  <div className="grid h-full w-full place-items-center bg-gradient-to-br from-[#EAF2FF] via-[#F3ECFF] to-[#FFEFEA]"><span className="serif gradient-text text-2xl">{c.name.slice(0, 1)}</span></div>
                )}
              </div>
              <p className="mt-2 line-clamp-2 text-xs font-semibold leading-snug transition group-hover:text-olive">{c.name}</p>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
