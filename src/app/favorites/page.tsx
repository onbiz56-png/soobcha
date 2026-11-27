import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { campaigns, categories, favorites } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { withViews } from "@/lib/campaigns";
import CampaignCard from "@/components/CampaignCard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Избранное", robots: { index: false } };

export default async function FavoritesPage() {
  const user = await requireUser("/favorites");
  const rows = await db
    .select({ c: campaigns, category: { name: categories.name, slug: categories.slug } })
    .from(favorites)
    .innerJoin(campaigns, eq(campaigns.id, favorites.campaignId))
    .leftJoin(categories, eq(categories.id, campaigns.categoryId))
    .where(eq(favorites.userId, user.id))
    .orderBy(desc(favorites.createdAt));
  const views = await withViews(rows);
  const now = new Date().toISOString();
  return (
    <div className="container-x pt-8">
      <h1 className="text-4xl">Избранное</h1>
      {views.length ? (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {views.map((v) => (
            <CampaignCard key={v.c.id} v={v} serverNow={now} isFav loggedIn />
          ))}
        </div>
      ) : (
        <div className="card mt-6 p-10 text-center">
          <p className="text-muted">Здесь появятся закупки, которые вы отметите сердечком.</p>
          <Link href="/catalog" className="btn btn-primary mt-4">Перейти в каталог</Link>
        </div>
      )}
    </div>
  );
}
