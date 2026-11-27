import type { Order } from "@/db/schema";
import { changeOrderStatusAction } from "@/app/actions/admin";
import { DELIVERY_METHODS, ORDER_STATUSES } from "@/lib/constants";
import { formatDate, formatMoney } from "@/lib/format";

export type AdminOrderRow = { o: Order; title: string; email: string; /** состав заказа текстом */ summary?: string };

export default function OrderAdminTable({ rows, showCampaign = true }: { rows: AdminOrderRow[]; showCampaign?: boolean }) {
  if (!rows.length) return <p className="card p-6 text-center text-sm text-muted">Заказов нет.</p>;
  return (
    <div className="card table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Заказ</th>
            {showCampaign && <th>Закупка</th>}
            <th>Покупатель</th>
            <th>Состав</th>
            <th>Сумма</th>
            <th>Получение</th>
            <th>Статус</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ o, title, email, summary }) => (
            <tr key={o.id}>
              <td className="whitespace-nowrap">
                <p className="font-medium">{o.number}</p>
                <p className="text-xs text-muted">{formatDate(o.createdAt)}</p>
              </td>
              {showCampaign && <td className="max-w-[200px]">{title}</td>}
              <td>
                <p>{o.contactName}</p>
                <p className="text-xs text-muted">{o.contactPhone}</p>
                <p className="text-xs text-muted">{email}</p>
              </td>
              <td className="max-w-[260px] text-xs">
                {summary || (o.variant ? `${o.variant}, ` : "")}
                <span className="block text-muted">{o.quantity} шт.</span>
              </td>
              <td className="whitespace-nowrap font-medium">{formatMoney(o.total)}</td>
              <td className="max-w-[200px] text-xs">
                {DELIVERY_METHODS[o.deliveryMethod as keyof typeof DELIVERY_METHODS] ?? o.deliveryMethod}
                {o.deliveryAddress && <span className="block text-muted">{o.deliveryAddress}</span>}
              </td>
              <td>
                <form action={changeOrderStatusAction} className="flex items-center gap-2">
                  <input type="hidden" name="id" value={o.id} />
                  <select name="status" defaultValue={o.status} className="input !min-h-9 !w-auto !py-1 text-sm" aria-label="Статус заказа">
                    {Object.entries(ORDER_STATUSES).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                  <button className="btn btn-outline btn-sm">ОК</button>
                </form>
                {o.paymentReportedAt && o.status === "awaiting_payment" && (
                  <p className="mt-1 text-xs text-olive">Покупатель сообщил об оплате {formatDate(o.paymentReportedAt, true)}</p>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
