import { and, desc, eq, ilike, or } from "drizzle-orm";
import { db } from "@/db";
import { campaigns, orders, users } from "@/db/schema";
import { requireStaff } from "@/lib/auth";
import { getOrderLines, linesSummary } from "@/lib/catalog";
import { ORDER_STATUSES } from "@/lib/constants";
import OrderAdminTable from "@/components/OrderAdminTable";

export const dynamic = "force-dynamic";

export default async function AdminOrders({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; campaign?: string }>;
}) {
  const user = await requireStaff();
  const { q, status, campaign } = await searchParams;
  const like = q ? `%${q.replace(/[%_]/g, "")}%` : null;
  const rows = await db
    .select({ o: orders, title: campaigns.title, email: users.email })
    .from(orders)
    .innerJoin(campaigns, eq(campaigns.id, orders.campaignId))
    .innerJoin(users, eq(users.id, orders.userId))
    .where(
      and(
        user.role === "admin" ? undefined : eq(campaigns.organizerId, user.id),
        status ? eq(orders.status, status) : undefined,
        campaign ? eq(orders.campaignId, Number(campaign)) : undefined,
        like ? or(ilike(orders.number, like), ilike(orders.contactName, like), ilike(orders.contactPhone, like), ilike(users.email, like)) : undefined,
      ),
    )
    .orderBy(desc(orders.createdAt))
    .limit(300);
  const lines = await getOrderLines(rows.map((r) => r.o.id));
  const camps = await db.select({ id: campaigns.id, title: campaigns.title }).from(campaigns).where(user.role === "admin" ? undefined : eq(campaigns.organizerId, user.id));
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl md:text-4xl">Заказы</h1>
        <a href={`/api/admin/export${campaign ? `?campaignId=${campaign}` : ""}`} className="btn btn-outline btn-sm">Выгрузить CSV</a>
      </div>
      <form className="mb-6 grid gap-3 sm:grid-cols-4">
        <input name="q" defaultValue={q} placeholder="Номер, имя, телефон, почта" className="input" />
        <select name="status" defaultValue={status ?? ""} className="input">
          <option value="">Все статусы</option>
          {Object.entries(ORDER_STATUSES).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
        <select name="campaign" defaultValue={campaign ?? ""} className="input">
          <option value="">Все закупки</option>
          {camps.map((c) => (
            <option key={c.id} value={c.id}>{c.title}</option>
          ))}
        </select>
        <button className="btn btn-primary">Найти</button>
      </form>
      <OrderAdminTable rows={rows.map((r) => ({ ...r, summary: linesSummary(lines.get(r.o.id), 10) }))} />
    </div>
  );
}
