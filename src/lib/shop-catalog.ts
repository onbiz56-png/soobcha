import "server-only";
import { and, asc, desc, eq, gte, ilike, inArray, lte, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { campaignItems, campaigns, categories, type CampaignItem } from "@/db/schema";
import { descendantIds } from "./category-tree";

export type ShopProduct = CampaignItem & {
  campaignSlug: string;
  campaignTitle: string;
  campaignStatus: string;
  campaignGoalType: string;
  campaignGoalTarget: number;
  categoryName: string | null;
  categorySlug: string | null;
  subcategoryName: string | null;
};

export type ShopFilters = {
  q?: string;
  category?: string; // slug категории (включая вложенные)
  priceMin?: string;
  priceMax?: string;
  brand?: string;
  hasDiscount?: string; // "1" — только со скидкой
  sort?: string;
  limit?: number;
};

export async function listShopProducts(f: ShopFilters = {}): Promise<ShopProduct[]> {
  const conds: (SQL | undefined)[] = [];
  conds.push(eq(campaignItems.isActive, true));
  conds.push(inArray(campaigns.status, ["open", "goal_reached", "scheduled"]));
  conds.push(sql`${campaigns.archivedAt} is null`);

  if (f.category) {
    const all = await db.select().from(categories);
    const cat = all.find((c) => c.slug === f.category);
    if (cat) {
      const ids = descendantIds(all, cat.id);
      conds.push(or(inArray(campaignItems.categoryId, ids), inArray(campaignItems.subcategoryId, ids)));
    } else {
      conds.push(sql`false`);
    }
  }

  const min = Number(f.priceMin);
  const max = Number(f.priceMax);
  if (Number.isFinite(min) && min > 0) conds.push(gte(campaignItems.price, Math.round(min)));
  if (Number.isFinite(max) && max > 0) conds.push(lte(campaignItems.price, Math.round(max)));

  if (f.brand?.trim()) {
    const like = `%${f.brand.trim().replace(/[%_]/g, "")}%`;
    conds.push(or(ilike(campaigns.brand, like), ilike(campaignItems.title, like)));
  }

  if (f.hasDiscount === "1") {
    conds.push(sql`${campaignItems.retailPrice} is not null and ${campaignItems.retailPrice} > ${campaignItems.price}`);
  }

  if (f.q?.trim()) {
    const like = `%${f.q.trim().replace(/[%_]/g, "")}%`;
    conds.push(or(ilike(campaignItems.title, like), ilike(campaignItems.description, like), ilike(campaigns.title, like)));
  }

  const sort = f.sort ?? "popular";
  const orderBy =
    sort === "price_asc"
      ? asc(campaignItems.price)
      : sort === "price_desc"
        ? desc(campaignItems.price)
        : sort === "discount"
          ? sql`${campaignItems.retailPrice} is null, (${campaignItems.retailPrice} - ${campaignItems.price}) desc`
          : sort === "new"
            ? desc(campaignItems.createdAt)
            : desc(campaignItems.sortOrder);

  const rows = await db
    .select({
      item: campaignItems,
      campaignSlug: campaigns.slug,
      campaignTitle: campaigns.title,
      campaignStatus: campaigns.status,
      campaignGoalType: campaigns.goalType,
      campaignGoalTarget: campaigns.goalTarget,
      categoryName: categories.name,
      categorySlug: categories.slug,
    })
    .from(campaignItems)
    .innerJoin(campaigns, eq(campaigns.id, campaignItems.campaignId))
    .leftJoin(categories, eq(categories.id, campaignItems.categoryId))
    .where(and(...conds))
    .orderBy(orderBy as never);

  // Подкатегории для подписей
  const allCats = await db.select({ id: categories.id, name: categories.name }).from(categories);
  const catName = new Map(allCats.map((c) => [c.id, c.name]));

  const out: ShopProduct[] = rows.map((r) => ({
    ...r.item,
    campaignSlug: r.campaignSlug,
    campaignTitle: r.campaignTitle,
    campaignStatus: r.campaignStatus,
    campaignGoalType: r.campaignGoalType,
    campaignGoalTarget: r.campaignGoalTarget,
    categoryName: r.categoryName,
    categorySlug: r.categorySlug,
    subcategoryName: r.item.subcategoryId ? catName.get(r.item.subcategoryId) ?? null : null,
  }));

  return f.limit ? out.slice(0, f.limit) : out;
}

export async function getShopProductById(id: number): Promise<ShopProduct | null> {
  const rows = await db
    .select({
      item: campaignItems,
      campaignSlug: campaigns.slug,
      campaignTitle: campaigns.title,
      campaignStatus: campaigns.status,
      campaignGoalType: campaigns.goalType,
      campaignGoalTarget: campaigns.goalTarget,
      categoryName: categories.name,
      categorySlug: categories.slug,
    })
    .from(campaignItems)
    .innerJoin(campaigns, eq(campaigns.id, campaignItems.campaignId))
    .leftJoin(categories, eq(categories.id, campaignItems.categoryId))
    .where(eq(campaignItems.id, id))
    .limit(1);
  if (!rows[0]) return null;
  const r = rows[0];
  const allCats = await db.select({ id: categories.id, name: categories.name }).from(categories);
  const catName = new Map(allCats.map((c) => [c.id, c.name]));
  return {
    ...r.item,
    campaignSlug: r.campaignSlug,
    campaignTitle: r.campaignTitle,
    campaignStatus: r.campaignStatus,
    campaignGoalType: r.campaignGoalType,
    campaignGoalTarget: r.campaignGoalTarget,
    categoryName: r.categoryName,
    categorySlug: r.categorySlug,
    subcategoryName: r.item.subcategoryId ? catName.get(r.item.subcategoryId) ?? null : null,
  };
}

/** Бренды для фильтра (из открытых закупок) */
export async function listShopBrands(): Promise<string[]> {
  const rows = await db
    .selectDistinct({ brand: campaigns.brand })
    .from(campaigns)
    .where(and(inArray(campaigns.status, ["open", "goal_reached", "scheduled"]), sql`${campaigns.brand} <> ''`));
  return rows.map((r) => r.brand).filter(Boolean).sort((a, b) => a.localeCompare(b, "ru"));
}
