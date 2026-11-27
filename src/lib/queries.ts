import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { banners, categories, favorites } from "@/db/schema";

export async function getFavIds(userId: number | undefined): Promise<Set<number>> {
  if (!userId) return new Set();
  const rows = await db.select({ id: favorites.campaignId }).from(favorites).where(eq(favorites.userId, userId));
  return new Set(rows.map((r) => r.id));
}

export const getCategories = () => db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.id));

export const getActiveBanners = () =>
  db.select().from(banners).where(eq(banners.isActive, true)).orderBy(asc(banners.sortOrder), asc(banners.id));
