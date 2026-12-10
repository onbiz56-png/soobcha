import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { campaigns, orders } from "@/db/schema";
import { cancelOrderAction, reportPaymentAction } from "@/app/actions/user";
import { requireUser } from "@/lib/auth";
import { getOrderLines } from "@/lib/catalog";
import { DEFAULT_PAYMENT_TEXT, DELIVERY_METHODS, ORDER_STATUSES, type OrderStatus } from "@/lib/constants";
import { formatDate, formatMoney, formatWeight } from "@/lib/format";
import OrderTimeline from "@/components/OrderTimeline";

export const dynamic = "force-dynamic";

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ number: string }>;
  searchParams: Promise<{ new?: string }>;
}) {
  const { number } = await params;
  const { new: isNew } = await searchParams;
  const user = await requireUser();
  const [row] = await db
    .select({ o: orders, c: campaigns })
    .from(orders)
    .innerJoin(campaigns, eq(campaigns.id, orders.campaignId))
    .where(and(eq(orders.number, decodeURIComponent(number)), eq(orders.userId, user.id)))
    .limit(1);
  if (!row) notFound();
  const { o, c } = row;
  const lines = (await getOrderLines([o.id])).get(o.id) ?? [];

  return (
    <div className="mx-auto max-w-3xl">
      {isNew && (
        <div className="mb-6 rounded-2xl bg-olive p-6 text-white">
          <h2 className="text-2xl">Вы в закупке!</h2>
          <p className="mt-2 text-sm text-white/90">
            Номер заказа: <strong>{o.number}</strong>. Деньги сейчас не списываются — когда закупка наберёт цель, мы пришлём реквизиты в личный кабинет и мессенджер.
          </p>
        </div>
      )}
      <Link href="/account/orders" className="text-sm text-muted hover:text-olive">← Все заказы</Link>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">Заказ {o.number}</h1>
        <span className="badge badge-olive">{ORDER_STATUSES[o.status as OrderStatus]}</span>
      </div>
      <p className="mt-1 text-sm text-muted">Оформлен {formatDate(o.createdAt, true)}</p>

      {o.status === "awaiting_payment" && (
        <section className="card mt-6 border-olive p-5">
          <h2 className="text-xl">Оплатите заказ</h2>
          <p className="mt-2 text-sm">Сумма к оплате: <strong>{formatMoney(o.total)}</strong></p>
          <p className="mt-2 whitespace-pre-line rounded-xl bg-beige/60 p-4 text-sm">{c.paymentInstructions.trim() || DEFAULT_PAYMENT_TEXT}</p>
          <p className="mt-2 text-xs text-muted">В комментарии к платежу укажите номер заказа {o.number}.</p>
          {o.paymentReportedAt ? (
            <p className="mt-3 text-sm">Вы сообщили об оплате {formatDate(o.paymentReportedAt, true)}. Организатор проверит поступление и подтвердит заказ.</p>
          ) : (
            <form action={reportPaymentAction} className="mt-4">
              <input type="hidden" name="number" value={o.number} />
              <button className="btn btn-primary">Я оплатил(а)</button>
            </form>
          )}
        </section>
      )}

      <section className="card mt-6 p-5">
        <h2 className="mb-4 text-xl">Статус заказа</h2>
        <OrderTimeline status={o.status} />
        {c.estimatedDelivery && <p className="mt-2 text-sm text-muted">Ориентировочные сроки получения: {c.estimatedDelivery}</p>}
      </section>

      <section className="card mt-6 p-5">
        <h2 className="mb-3 text-xl">Состав заказа</h2>
        <Link href={`/campaigns/${c.slug}`} className="font-medium hover:text-olive">{c.title}</Link>
        {lines.length > 0 ? (
          <ul className="mt-3 divide-y divide-line text-sm">
            {lines.map((l) => (
              <li key={l.id} className="flex justify-between gap-4 py-2.5">
                <div className="min-w-0">
                  <p>{l.title}</p>
                  {l.variant && <p className="text-xs text-muted">{l.variant}</p>}
                  <p className="text-xs text-muted">{formatMoney(l.unitPrice)} × {l.quantity} шт.</p>
                </div>
                <span className="shrink-0 font-medium">{formatMoney(l.total)}</span>
              </li>
            ))}
          </ul>
        ) : (
          o.variant && <p className="mt-2 text-sm text-muted">{o.variant}</p>
        )}
        <dl className="mt-3 divide-y divide-line border-t border-line text-sm">
          <Row k="Всего единиц" v={`${o.quantity} шт.`} />
          {o.commission ? <Row k="В том числе комиссия организатора" v={formatMoney(o.commission)} /> : null}
          {o.weightGrams ? <Row k="Вес заказа" v={formatWeight(o.weightGrams)} /> : null}
          <Row k="Итого" v={formatMoney(o.total)} bold />
          <Row k="Получение" v={DELIVERY_METHODS[o.deliveryMethod as keyof typeof DELIVERY_METHODS] ?? o.deliveryMethod} />
          {o.deliveryAddress && <Row k="Адрес" v={o.deliveryAddress} />}
          <Row k="Получатель" v={`${o.contactName}, ${o.contactPhone}`} />
          {o.paidAt && <Row k="Оплачен" v={formatDate(o.paidAt, true)} />}
          {o.refundedAt && <Row k="Возврат выполнен" v={formatDate(o.refundedAt, true)} />}
        </dl>
      </section>

      {["joined", "awaiting_payment"].includes(o.status) && (
        <form action={cancelOrderAction} className="mt-6">
          <input type="hidden" name="number" value={o.number} />
          <button className="btn btn-outline btn-sm">Отменить участие</button>
        </form>
      )}
      <p className="mt-6 text-sm text-muted">
        Вопросы по заказу? <Link href={`/account/support?order=${o.number}`} className="font-semibold text-olive hover:underline">Написать в поддержку</Link>
      </p>
    </div>
  );
}

function Row({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return (
    <div className="flex justify-between gap-4 py-2.5">
      <dt className="text-muted">{k}</dt>
      <dd className={`text-right ${bold ? "font-semibold" : ""}`}>{v}</dd>
    </div>
  );
}
