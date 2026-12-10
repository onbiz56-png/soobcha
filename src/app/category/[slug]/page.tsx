import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { categories } from "@/db/schema";
import { children as childCats, pathTo } from "@/lib/category-tree";
import { getCategories } from "@/lib/queries";
import ShopCatalog, { type ShopCatalogParams } from "@/components/ShopCatalog";

export const dynamic = "force-dynamic";

async function getCat(slug: string) {
  const [c] = await db.select().from(categories).where(eq(categories.slug, slug)).limit(1);
  return c;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const c = await getCat((await params).slug);
  if (!c) return {};
  return { title: c.name, description: `Товары: ${c.name}. ${c.description}` };
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<ShopCatalogParams>;
}) {
  const { slug } = await params;
  const cat = await getCat(slug);
  if (!cat) notFound();
  const sp = await searchParams;
  const all = await getCategories();
  const path = pathTo(all, cat.id);
  const subs = childCats(all, cat.id);
  return (
    <div className="container-x pt-8">
      <nav className="text-sm text-muted" aria-label="Путь">
        <Link href="/catalog" className="hover:text-olive">
          Каталог
        </Link>
        {path.map((p, i) => (
          <span key={p.id}>
            {" / "}
            {i === path.length - 1 ? <span>{p.name}</span> : <Link href={`/category/${p.slug}`} className="hover:text-olive">{p.name}</Link>}
          </span>
        ))}
      </nav>
      <h1 className="text-4xl">{cat.name}</h1>
      {cat.description && <p className="mt-2 whitespace-pre-line text-muted">{cat.description}</p>}
      {subs.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2" aria-label="Подкатегории">
          {subs.map((x) => (
            <Link key={x.id} href={`/category/${x.slug}`} className="badge badge-outline hover:border-olive">
              {x.name}
            </Link>
          ))}
        </div>
      )}
      <ShopCatalog params={{ ...sp, category: slug }} action={`/category/${slug}`} />
    </div>
  );
}
