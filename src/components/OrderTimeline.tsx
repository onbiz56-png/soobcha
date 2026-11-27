import { ORDER_STATUSES, ORDER_TIMELINE, TIMELINE_LABELS, type OrderStatus } from "@/lib/constants";

export default function OrderTimeline({ status }: { status: string }) {
  if (["cancelled", "refund_pending", "refunded"].includes(status)) {
    return (
      <div className="rounded-xl bg-beige px-4 py-3 text-sm">
        Статус: <strong>{ORDER_STATUSES[status as OrderStatus]}</strong>
        {status === "refund_pending" && " — мы оформляем возврат, он придёт тем же способом, которым вы платили."}
        {status === "cancelled" && " — заказ не учитывается в закупке, оплата не требуется."}
      </div>
    );
  }
  const idx = ORDER_TIMELINE.indexOf(status as OrderStatus);
  return (
    <ol className="space-y-0">
      {ORDER_TIMELINE.map((s, i) => {
        const done = i <= idx;
        return (
          <li key={s} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span className={`mt-1 h-3.5 w-3.5 rounded-full border-2 ${done ? "border-olive bg-olive" : "border-line bg-white"}`} />
              {i < ORDER_TIMELINE.length - 1 && <span className={`w-px flex-1 ${i < idx ? "bg-olive" : "bg-line"}`} />}
            </div>
            <p className={`pb-4 text-sm ${i === idx ? "font-semibold" : done ? "" : "text-muted"}`}>{TIMELINE_LABELS[s]}</p>
          </li>
        );
      })}
    </ol>
  );
}
