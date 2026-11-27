import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { campaigns, orders, users } from "@/db/schema";
import { getUser, isStaff } from "@/lib/auth";
import { getOrderLines, lineLabel } from "@/lib/catalog";
import { DELIVERY_METHODS, ORDER_STATUSES, type OrderStatus } from "@/lib/constants";

export const dynamic = "force-dynamic";

const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV с разделителем «;» и BOM — открывается в Excel без настроек */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user || !isStaff(user)) return new Response("Forbidden", { status: 403 });
  const url = new URL(req.url);
  const campaignId = Number(url.searchParams.get("campaignId")) || 0;
  const conds = [];
  if (campaignId) conds.push(eq(orders.campaignId, campaignId));
  if (user.role !== "admin") conds.push(eq(campaigns.organizerId, user.id));
  const rows = await db
    .select({ o: orders, c: campaigns.title, email: users.email })
    .from(orders)
    .innerJoin(campaigns, eq(campaigns.id, orders.campaignId))
    .innerJoin(users, eq(users.id, orders.userId))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(orders.createdAt));
  const lineMap = await getOrderLines(rows.map((r) => r.o.id));
  const head = ["Номер", "Дата", "Закупка", "Состав заказа", "Кол-во", "Сумма", "Статус", "Получение", "Адрес", "Получатель", "Телефон", "Email", "Оплачен", "Комментарий"];
  const lines = [head.join(";")];
  for (const { o, c, email } of rows) {
    lines.push(
      [
        o.number,
        o.createdAt.toISOString(),
        c,
        (lineMap.get(o.id) ?? []).map((l) => `${lineLabel(l)} по ${l.unitPrice} ₽`).join(" | ") || o.variant,
        o.quantity,
        o.total,
        ORDER_STATUSES[o.status as OrderStatus],
        DELIVERY_METHODS[o.deliveryMethod as keyof typeof DELIVERY_METHODS] ?? o.deliveryMethod,
        o.deliveryAddress,
        o.contactName,
        o.contactPhone,
        email,
        o.paidAt?.toISOString() ?? "",
        o.comment,
      ]
        .map(cell)
        .join(";"),
    );
  }
  return new Response("\uFEFF" + lines.join("\r\n"), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="orders${campaignId ? `-${campaignId}` : ""}.csv"`,
    },
  });
}
