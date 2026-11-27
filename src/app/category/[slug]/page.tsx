import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { categories } from "@/db/schema";
import Catalog, { type CatalogParams } from "@/components/Catalog";

export const dynamic = "force-dynamic";

async function getCat(slug: string) {
  const [c] = await db.select().from(categories).where(eq(categories.slug, slug)).limit(1);
  return c;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const c = await getCat((await params).slug);
  if (!c) return {};
  return { title: c.name, description: `Совместные закупки: ${c.name}. ${c.description}` };
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<CatalogParams>;
}) {
  const { slug } = await params;
  const cat = await getCat(slug);
  if (!cat) notFound();
  const sp = await searchParams;
  return (
    <div className="container-x pt-8">
      <p className="text-sm text-muted">Категория</p>
      <h1 className="text-4xl">{cat.name}</h1>
      {cat.description && <p className="mt-2 text-muted">{cat.description}</p>}
      <Catalog params={sp} fixedCategory={slug} action={`/category/${slug}`} />
    </div>
  );
}
