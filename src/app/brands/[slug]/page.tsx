import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getUser } from "@/lib/auth";
import { getBrandBySlug, getBrandCategories } from "@/lib/brands";
import { listPublicCampaigns } from "@/lib/campaigns";
import { children as childCats, descendantIds, pathTo } from "@/lib/category-tree";
import { getFavIds } from "@/lib/queries";
import CampaignCard from "@/components/CampaignCard";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const b = await getBrandBySlug((await params).slug);
  if (!b) return {};
  return { title: b.name, description: b.description || `Совместные закупки бренда ${b.name}` };
}

export default async function BrandPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ cat?: string }>;
}) {
  const { slug } = await params;
  const { cat } = await searchParams;
  const brand = await getBrandBySlug(slug);
  if (!brand || !brand.isActive) notFound();
  const user = await getUser();
  const cats = await getBrandCategories(brand.id);
  const selected = cat ? cats.find((c) => c.id === Number(cat)) : undefined;
  const path = selected ? pathTo(cats, selected.id) : [];
  // выбрана категория — показываем её подкатегории, иначе — верхний уровень бренда
  const subs = selected ? childCats(cats, selected.id) : cats.filter((c) => c.parentId == null || !cats.some((x) => x.id === c.parentId)).sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  const [views, favs] = await Promise.all([
    listPublicCampaigns({ brandId: brand.id, brandCategoryIds: selected ? descendantIds(cats, selected.id) : undefined }),
    getFavIds(user?.id),
  ]);
  const now = new Date().toISOString();
  return (
    <div className="container-x pt-8">
      <nav className="text-sm text-muted" aria-label="Путь">
        <Link href="/brands" className="hover:text-olive">Бренды</Link>
        {" / "}
        {selected ? <Link href={`/brands/${brand.slug}`} className="hover:text-olive">{brand.name}</Link> : <span>{brand.name}</span>}
        {path.map((p, i) => (
          <span key={p.id}>
            {" / "}
            {i === path.length - 1 ? <span>{p.name}</span> : <Link href={`/brands/${brand.slug}?cat=${p.id}`} className="hover:text-olive">{p.name}</Link>}
          </span>
        ))}
      </nav>

      <div className="mt-3 flex items-center gap-4">
        {brand.logo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={brand.logo} alt="" className="h-16 w-16 rounded-xl border border-line bg-white object-contain p-1" />
        )}
        <div>
          <h1 className="text-4xl">{selected ? selected.name : brand.name}</h1>
          {selected && <p className="text-sm text-muted">{brand.name}</p>}
        </div>
      </div>
      {!selected && brand.description && <p className="mt-3 max-w-3xl whitespace-pre-line text-muted">{brand.description}</p>}

      {subs.length > 0 && (
        <div className="mt-5 flex flex-wrap gap-2" aria-label="Категории">
          {subs.map((c) => (
            <Link key={c.id} href={`/brands/${brand.slug}?cat=${c.id}`} className="badge badge-outline !px-4 !py-2 text-sm hover:border-olive">{c.name}</Link>
          ))}
        </div>
      )}

      <section className="mt-8">
        <h2 className="text-2xl">Закупки{selected ? ` · ${selected.name}` : ""}</h2>
        {views.length ? (
          <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {views.map((v) => (
              <CampaignCard key={v.c.id} v={v} serverNow={now} isFav={favs.has(v.c.id)} loggedIn={!!user} />
            ))}
          </div>
        ) : (
          <p className="mt-4 rounded-xl bg-beige px-4 py-3 text-sm">Актуальных закупок в этой категории пока нет. Загляните позже.</p>
        )}
      </section>
    </div>
  );
}
