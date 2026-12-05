import Link from "next/link";
import { and, count, desc, eq, gte, isNull, ne, notInArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { campaigns, orderItems, orders, supportTickets, users } from "@/db/schema";
import { requireStaff } from "@/lib/auth";
import { withViews } from "@/lib/campaigns";
import { EXCLUDED_ORDER_STATUSES } from "@/lib/constants";
import { formatMoney, priceFrom } from "@/lib/format";
import ProgressBar from "@/components/ProgressBar";

export const dynamic = "force-dynamic";

const MARGIN_RATE = 0.15; // базовая доля чистой прибыли организатора (15%)

export default async function AdminHome() {
  const user = await requireStaff();
  const own = user.role === "admin" ? undefined : eq(campaigns.organizerId, user.id);
  const countedOrders = notInArray(orders.status, [...EXCLUDED_ORDER_STATUSES]);

  // Начало текущего дня по МСК (UTC+3)
  const now = new Date();
  const mskNow = new Date(now.getTime() + 3 * 3600000);
  mskNow.setUTCHours(0, 0, 0, 0);
  const startOfDayUtc = new Date(mskNow.getTime() - 3 * 3600000);

  const [
    activeRows,
    [reported],
    [tickets],
    [todayStats],
    [totalStats],
    topProducts,
    topClients,
    allCampaignsForSpeed,
  ] = await Promise.all([
    db
      .select({ c: campaigns, category: { name: sql<string>`''`, slug: sql<string>`''` } })
      .from(campaigns)
      .where(and(own, isNull(campaigns.archivedAt), sql`${campaigns.status} in ('open','goal_reached','scheduled','supplier','in_transit','ready')`)),
    db
      .select({ n: count() })
      .from(orders)
      .innerJoin(campaigns, eq(campaigns.id, orders.campaignId))
      .where(and(own, eq(orders.status, "awaiting_payment"), sql`${orders.paymentReportedAt} is not null`)),
    db.select({ n: count() }).from(supportTickets).where(eq(supportTickets.status, "open")),
    // Заказы за день
    db
      .select({
        ordersCount: count(),
        ordersSum: sql<number>`coalesce(sum(${orders.total}), 0)::int`,
      })
      .from(orders)
      .innerJoin(campaigns, eq(campaigns.id, orders.campaignId))
      .where(and(own, countedOrders, gte(orders.createdAt, startOfDayUtc))),
    // Общая статистика за всё время
    db
      .select({
        ordersCount: count(),
        ordersSum: sql<number>`coalesce(sum(${orders.total}), 0)::int`,
      })
      .from(orders)
      .innerJoin(campaigns, eq(campaigns.id, orders.campaignId))
      .where(and(own, countedOrders)),
    // Топ-10 товаров по количеству продаж
    db
      .select({
        title: orderItems.title,
        unitsSold: sql<number>`coalesce(sum(${orderItems.quantity}), 0)::int`,
        revenue: sql<number>`coalesce(sum(${orderItems.total}), 0)::int`,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .innerJoin(campaigns, eq(campaigns.id, orders.campaignId))
      .where(and(own, countedOrders))
      .groupBy(orderItems.title)
      .orderBy(desc(sql`sum(${orderItems.quantity})`))
      .limit(10),
    // Топ-5 клиентов с самыми большими покупками
    db
      .select({
        userId: users.id,
        name: users.name,
        email: users.email,
        ordersCount: count(),
        totalSpent: sql<number>`coalesce(sum(${orders.total}), 0)::int`,
      })
      .from(orders)
      .innerJoin(users, eq(users.id, orders.userId))
      .innerJoin(campaigns, eq(campaigns.id, orders.campaignId))
      .where(and(own, countedOrders))
      .groupBy(users.id, users.name, users.email)
      .orderBy(desc(sql`sum(${orders.total})`))
      .limit(5),
    // Кандидаты для Топ-5 самых быстрособираемых закупок
    db
      .select({ c: campaigns, category: { name: sql<string>`''`, slug: sql<string>`''` } })
      .from(campaigns)
      .where(and(own, ne(campaigns.status, "draft"), ne(campaigns.status, "cancelled")))
      .limit(50),
  ]);

  const views = await withViews(activeRows);
  const pending = views.filter((v) => v.pendingDecision);

  const speedViews = await withViews(allCampaignsForSpeed);
  const topFastestCampaigns = speedViews
    .filter((v) => v.percent > 0)
    .map((v) => {
      const elapsedHours = Math.max(1, (now.getTime() - new Date(v.c.startsAt).getTime()) / 3600000);
      const velocity = v.percent / elapsedHours; // % цели в час
      return { ...v, elapsedHours, velocity };
    })
    .sort((a, b) => b.velocity - a.velocity)
    .slice(0, 5);

  const todayOrdersCount = todayStats?.ordersCount ?? 0;
  const todayOrdersSum = todayStats?.ordersSum ?? 0;
  const todayNetProfit = Math.round(todayOrdersSum * MARGIN_RATE);

  const totalOrdersSum = totalStats?.ordersSum ?? 0;
  const totalNetProfit = Math.round(totalOrdersSum * MARGIN_RATE);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl md:text-4xl">Обзор</h1>
          <p className="text-xs text-muted">Ключевые показатели, продажи и рейтинги по закупкам</p>
        </div>
      </div>

      {pending.length > 0 && (
        <section className="card border-olive bg-beige/40 p-4">
          <h2 className="text-lg font-medium">Цель не набрана — нужно решение</h2>
          <p className="mt-1 text-xs text-muted">Срок сбора истёк. Продлите закупку или закройте — тогда она уйдёт в архив, а заказы будут отменены.</p>
          <ul className="mt-2.5 space-y-2">
            {pending.map((v) => (
              <li key={v.c.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{v.displayTitle} — {v.progressText}</span>
                <Link href={`/admin/campaigns/${v.c.id}`} className="btn btn-primary btn-sm">Решить</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Главные финансовые и операционные показатели за день */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="card p-4">
          <p className="text-xs text-muted">Заказов за сегодня</p>
          <p className="serif mt-1 text-3xl">{todayOrdersCount}</p>
          <p className="mt-1 text-[11px] text-muted">Всего за всё время: {totalStats?.ordersCount ?? 0}</p>
        </div>

        <div className="card p-4">
          <p className="text-xs text-muted">Сумма заказов за сегодня</p>
          <p className="serif mt-1 text-3xl">{formatMoney(todayOrdersSum)}</p>
          <p className="mt-1 text-[11px] text-muted">Общий оборот: {formatMoney(totalOrdersSum)}</p>
        </div>

        <div className="card border-olive/40 bg-beige/30 p-4">
          <p className="text-xs text-muted">Чистая прибыль за сегодня (15%)</p>
          <p className="serif mt-1 text-3xl text-olive">{formatMoney(todayNetProfit)}</p>
          <p className="mt-1 text-[11px] text-muted">За всё время: {formatMoney(totalNetProfit)}</p>
        </div>

        <Stat label="Активных закупок" value={views.length} href="/admin/campaigns" />
        <Stat label="Сообщили об оплате" value={reported.n} href="/admin/orders?status=awaiting_payment" />
        {user.role === "admin" && <Stat label="Открытых обращений" value={tickets.n} href="/admin/support" />}
      </section>

      {/* Рейтинги дашборда (2 колонки) */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Топ-5 самых быстрособираемых закупок */}
        <section className="card p-4">
          <h2 className="text-lg font-medium">Топ-5 самых быстрособираемых закупок</h2>
          <p className="mb-3 text-xs text-muted">По скорости набора цели (% в час с момента старта)</p>
          {topFastestCampaigns.length > 0 ? (
            <div className="space-y-3">
              {topFastestCampaigns.map((v, idx) => (
                <Link
                  key={v.c.id}
                  href={`/admin/campaigns/${v.c.id}`}
                  className="block rounded-xl border border-line p-3 transition hover:border-olive"
                >
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-medium">
                      <span className="mr-1.5 text-xs font-bold text-olive">#{idx + 1}</span>
                      {v.displayTitle}
                    </span>
                    <span className="shrink-0 text-xs font-semibold text-olive">
                      {v.velocity >= 1 ? `${v.velocity.toFixed(1)}%/ч` : `${(v.velocity * 24).toFixed(1)}%/дн`}
                    </span>
                  </div>
                  <div className="mt-1.5">
                    <ProgressBar percent={v.percent} reached={v.goalReached} />
                  </div>
                  <p className="mt-1 text-[11px] text-muted">
                    Собрано {v.percent}% ({v.progressText})
                  </p>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">Пока недостаточно данных по сборам.</p>
          )}
        </section>

        {/* Топ-10 товаров по количеству продаж */}
        <section className="card p-4">
          <h2 className="text-lg font-medium">Топ-10 товаров по продажам</h2>
          <p className="mb-3 text-xs text-muted">По количеству заказанных единиц</p>
          {topProducts.length > 0 ? (
            <div className="divide-y divide-line">
              {topProducts.map((p, idx) => (
                <div key={p.title + idx} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      <span className="mr-1.5 text-xs font-bold text-olive">#{idx + 1}</span>
                      {p.title}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="font-semibold">{p.unitsSold} шт.</span>
                    <span className="ml-2 text-xs text-muted">{formatMoney(p.revenue)}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">Продаж пока нет.</p>
          )}
        </section>

        {/* Топ-5 клиентов с самыми большими покупками */}
        <section className="card p-4">
          <h2 className="text-lg font-medium">Топ-5 клиентов по сумме покупок</h2>
          <p className="mb-3 text-xs text-muted">Самые активные покупатели</p>
          {topClients.length > 0 ? (
            <div className="divide-y divide-line">
              {topClients.map((cl, idx) => (
                <div key={cl.userId} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      <span className="mr-1.5 text-xs font-bold text-olive">#{idx + 1}</span>
                      {cl.name}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {cl.email} · заказов: {cl.ordersCount}
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold">{formatMoney(cl.totalSpent)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">Покупателей пока нет.</p>
          )}
        </section>

        {/* Топ-5 рефералов */}
        <section className="card p-4">
          <h2 className="text-lg font-medium">Топ-5 рефералов</h2>
          <p className="mb-3 text-xs text-muted">Лидеры по приглашённым участникам</p>
          <div className="rounded-xl bg-beige/50 p-4 text-sm text-muted">
            Реферальная программа ещё не подключена. Как только добавим реферальные ссылки для пользователей, здесь появится рейтинг пригласивших участников.
          </div>
        </section>
      </div>

      {/* Активные закупки */}
      <section>
        <h2 className="mb-3 text-xl font-medium">Активные закупки ({views.length})</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {views.map((v) => (
            <Link key={v.c.id} href={`/admin/campaigns/${v.c.id}`} className="card space-y-2 p-4 hover:border-olive">
              <div className="flex justify-between gap-2">
                <p className="font-medium">{v.displayTitle}</p>
                <span className="text-sm text-muted">{v.items.count ? priceFrom(v.items.min, v.items.max) : "—"}</span>
              </div>
              <ProgressBar percent={v.percent} reached={v.goalReached} />
              <p className="text-xs text-muted">{v.progressText}</p>
            </Link>
          ))}
          {!views.length && <p className="card p-5 text-sm text-muted">Активных закупок нет.</p>}
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value, href }: { label: string; value: number; href?: string }) {
  const inner = (
    <div className="card p-4 transition hover:border-olive">
      <p className="text-xs text-muted">{label}</p>
      <p className="serif mt-1 text-3xl">{value}</p>
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}
