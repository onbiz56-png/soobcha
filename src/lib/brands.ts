import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { brandCategories, brands, campaigns, type Brand, type BrandCategory } from "@/db/schema";
import { flattenTree, pathTo } from "./category-tree";

export const getBrandCategories = (brandId: number) =>
  db.select().from(brandCategories).where(eq(brandCategories.brandId, brandId)).orderBy(asc(brandCategories.sortOrder), asc(brandCategories.id));

export async function getBrandBySlug(slug: string): Promise<Brand | undefined> {
  const [b] = await db.select().from(brands).where(eq(brands.slug, slug)).limit(1);
  return b;
}

/** Бренды для витрины с количеством актуальных закупок */
export async function listBrandsWithCounts(opts: { onlyActive?: boolean } = {}) {
  const list = await db
    .select()
    .from(brands)
    .where(opts.onlyActive === false ? undefined : eq(brands.isActive, true))
    .orderBy(asc(brands.sortOrder), asc(brands.name));
  if (!list.length) return [];
  const counts = await db
    .select({ id: campaigns.brandId, n: sql<number>`count(*)::int` })
    .from(campaigns)
    .where(
      and(
        inArray(campaigns.brandId, list.map((b) => b.id)),
        inArray(campaigns.status, ["scheduled", "open", "goal_reached"]),
        sql`${campaigns.archivedAt} is null`,
      ),
    )
    .groupBy(campaigns.brandId);
  const map = new Map(counts.map((c) => [c.id, c.n]));
  return list.map((b) => ({ ...b, campaigns: map.get(b.id) ?? 0 }));
}

/** Данные для выбора бренда/категории бренда в форме закупки */
export async function getBrandOptions() {
  const list = await db.select().from(brands).orderBy(asc(brands.sortOrder), asc(brands.name));
  if (!list.length) return [];
  const cats = await db.select().from(brandCategories).orderBy(asc(brandCategories.sortOrder), asc(brandCategories.id));
  return list.map((b) => ({
    brand: { id: b.id, name: b.name },
    cats: flattenTree(cats.filter((c) => c.brandId === b.id)).map((c) => ({ id: c.id, name: c.name, depth: c.depth })),
  }));
}

/** Бренд и путь по его категориям для «хлебных крошек» на странице закупки */
export async function getBrandContext(brandId: number | null, brandCategoryId: number | null) {
  if (!brandId) return null;
  const [b] = await db.select().from(brands).where(eq(brands.id, brandId)).limit(1);
  if (!b) return null;
  const path: BrandCategory[] = brandCategoryId ? pathTo(await getBrandCategories(brandId), brandCategoryId) : [];
  return { brand: b, path };
}
