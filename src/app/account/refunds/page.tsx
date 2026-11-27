import { requireUser } from "@/lib/auth";
import { getUserOrders } from "@/lib/user-orders";
import OrderList from "@/components/OrderList";

export const dynamic = "force-dynamic";

export default async function RefundsPage() {
  const user = await requireUser();
  const all = (await getUserOrders(user.id)).filter((x) => ["refund_pending", "refunded", "cancelled"].includes(x.o.status));
  return (
    <div>
      <h1 className="mb-2 text-3xl md:text-4xl">Возвраты и отмены</h1>
      <p className="mb-6 text-sm text-muted">Заказы, которые были отменены или по которым оформлен возврат. Условия — на странице «Оплата и возврат».</p>
      <OrderList items={all} empty="Возвратов и отмен нет." />
    </div>
  );
}
