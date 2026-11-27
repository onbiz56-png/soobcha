import "server-only";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { campaigns, orders } from "@/db/schema";
import type { OrderWithCampaign } from "@/components/OrderList";
import { getOrderLines, linesSummary } from "./catalog";

export async function getUserOrders(userId: number): Promise<OrderWithCampaign[]> {
  const rows = await db
    .select({ o: orders, title: campaigns.title, slug: campaigns.slug, images: campaigns.images })
    .from(orders)
    .innerJoin(campaigns, eq(campaigns.id, orders.campaignId))
    .where(eq(orders.userId, userId))
    .orderBy(desc(orders.createdAt));
  const lines = await getOrderLines(rows.map((r) => r.o.id));
  return rows.map((r) => ({ o: r.o, title: r.title, slug: r.slug, image: r.images[0] ?? null, summary: linesSummary(lines.get(r.o.id)) }));
}
