import Link from "next/link";
import { ORDER_STATUSES, type OrderStatus } from "@/lib/constants";
import { formatDate, formatMoney } from "@/lib/format";
import type { Order } from "@/db/schema";

export type OrderWithCampaign = { o: Order; title: string; slug: string; image: string | null; percent?: number; summary?: string };

export default function OrderList({ items, empty }: { items: OrderWithCampaign[]; empty: string }) {
  if (!items.length) return <div className="card p-8 text-center text-muted">{empty}</div>;
  return (
    <div className="space-y-3">
      {items.map(({ o, title, image, summary }) => (
        <Link key={o.id} href={`/account/orders/${o.number}`} className="card flex gap-4 p-4 transition hover:border-olive">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {image && <img src={image} alt="" className="h-20 w-20 shrink-0 rounded-xl object-cover" />}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted">{o.number} · {formatDate(o.createdAt)}</span>
              <span className={`badge ${o.status === "awaiting_payment" ? "badge-olive" : ""}`}>{ORDER_STATUSES[o.status as OrderStatus]}</span>
            </div>
            <h3 className="mt-1 truncate text-base">{title}</h3>
            {summary && <p className="mt-0.5 truncate text-sm">{summary}</p>}
            <p className="mt-1 text-sm text-muted">
              {!summary && o.variant && `${o.variant} · `}{o.quantity} шт. · <span className="font-semibold text-ink">{formatMoney(o.total)}</span>
            </p>
          </div>
        </Link>
      ))}
    </div>
  );
}
