import type { MetadataRoute } from "next";
import { db } from "@/db";
import { campaigns, categories } from "@/db/schema";
import { inArray } from "drizzle-orm";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const [cs, cats] = await Promise.all([
    db.select({ slug: campaigns.slug, updatedAt: campaigns.updatedAt }).from(campaigns).where(inArray(campaigns.status, ["scheduled", "open", "goal_reached", "supplier", "in_transit", "ready", "completed"])),
    db.select({ slug: categories.slug }).from(categories),
  ]);
  const pages = ["how-it-works", "delivery", "payment", "contacts", "faq", "privacy", "offer"];
  return [
    { url: base, changeFrequency: "daily", priority: 1 },
    { url: `${base}/catalog`, changeFrequency: "daily", priority: 0.9 },
    ...cats.map((c) => ({ url: `${base}/category/${c.slug}`, changeFrequency: "daily" as const, priority: 0.8 })),
    ...cs.map((c) => ({ url: `${base}/campaigns/${c.slug}`, lastModified: c.updatedAt, priority: 0.7 })),
    ...pages.map((p) => ({ url: `${base}/${p}`, priority: 0.4 })),
  ];
}
