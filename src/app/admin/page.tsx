import Link from "next/link";
import { and, count, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { campaigns, orders, supportTickets } from "@/db/schema";
import { requireStaff } from "@/lib/auth";
import { withViews } from "@/lib/campaigns";
import { priceFrom } from "@/lib/format";
import ProgressBar from "@/components/ProgressBar";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  const user = await requireStaff();
  const own = user.role === "admin" ? undefined : eq(campaigns.organizerId, user.id);
  const rows = await db
    .select({ c: campaigns, category: { name: sql<string>`''`, slug: sql<string>`''` } })
    .from(campaigns)
    .where(and(own, isNull(campaigns.archivedAt), sql`${campaigns.status} in ('open','goal_reached','scheduled','supplier','in_transit','ready')`));
  const views = await withViews(rows);
  const pending = views.filter((v) => v.pendingDecision);
  const [reported] = await db
    .select({ n: count() })
    .from(orders)
    .innerJoin(campaigns, eq(campaigns.id, orders.campaignId))
    .where(and(own, eq(orders.status, "awaiting_payment"), sql`${orders.paymentReportedAt} is not null`));
  const [tickets] = await db.select({ n: count() }).from(supportTickets).where(eq(supportTickets.status, "open"));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl md:text-4xl">Обзор</h1>
        <Link href="/admin/campaigns/new" className="btn btn-primary">Создать закупку</Link>
      </div>

      {pending.length > 0 && (
        <section className="card border-olive p-5">
          <h2 className="text-xl">Цель не набрана — нужно решение</h2>
          <p className="mt-1 text-sm text-muted">Срок сбора истёк. Продлите закупку или закройте — тогда она уйдёт в архив, а заказы будут отменены.</p>
          <ul className="mt-3 space-y-2">
            {pending.map((v) => (
              <li key={v.c.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{v.c.title} — {v.progressText}</span>
                <Link href={`/admin/campaigns/${v.c.id}`} className="btn btn-primary btn-sm">Решить</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Активных закупок" value={views.length} />
        <Stat label="Сообщили об оплате" value={reported.n} href="/admin/orders?status=awaiting_payment" />
        {user.role === "admin" && <Stat label="Открытых обращений" value={tickets.n} href="/admin/support" />}
      </div>

      <section>
        <h2 className="mb-4 text-2xl">Активные закупки</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {views.map((v) => (
            <Link key={v.c.id} href={`/admin/campaigns/${v.c.id}`} className="card space-y-2 p-4 hover:border-olive">
              <div className="flex justify-between gap-2">
                <p className="font-medium">{v.c.title}</p>
                <span className="text-sm text-muted">{v.items.count ? priceFrom(v.items.min, v.items.max) : "—"}</span>
              </div>
              <ProgressBar percent={v.percent} reached={v.goalReached} />
              <p className="text-xs text-muted">{v.progressText}</p>
            </Link>
          ))}
          {!views.length && <p className="card p-6 text-sm text-muted">Активных закупок нет.</p>}
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value, href }: { label: string; value: number; href?: string }) {
  const inner = (
    <div className="card p-5">
      <p className="text-sm text-muted">{label}</p>
      <p className="serif mt-1 text-4xl">{value}</p>
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}
