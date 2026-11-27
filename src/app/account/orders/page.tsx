import { requireUser } from "@/lib/auth";
import { getUserOrders } from "@/lib/user-orders";
import OrderList from "@/components/OrderList";

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const user = await requireUser();
  const all = await getUserOrders(user.id);
  return (
    <div>
      <h1 className="mb-6 text-3xl md:text-4xl">История заказов</h1>
      <OrderList items={all} empty="Вы ещё не участвовали в закупках." />
    </div>
  );
}
