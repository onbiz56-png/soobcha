import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { logoutAction } from "@/app/actions/auth";
import { markNotificationsReadAction } from "@/app/actions/user";
import { requireUser } from "@/lib/auth";
import { getCampaignBySlug } from "@/lib/campaigns";
import { formatDate } from "@/lib/format";
import { getUserOrders } from "@/lib/user-orders";
import OrderList from "@/components/OrderList";
import ProgressBar from "@/components/ProgressBar";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const user = await requireUser();
  const all = await getUserOrders(user.id);
  const active = all.filter((x) => !["received", "cancelled", "refunded"].includes(x.o.status));
  const slugs = Array.from(new Set(active.map((a) => a.slug)));
  const views = (await Promise.all(slugs.map((s) => getCampaignBySlug(s)))).filter((v) => !!v);
  const notes = await db.select().from(notifications).where(eq(notifications.userId, user.id)).orderBy(desc(notifications.createdAt)).limit(10);
  const unread = notes.filter((n) => !n.readAt).length;

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_380px]">
      <div className="space-y-10">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl md:text-4xl">Здравствуйте, {user.name}!</h1>
            <p className="mt-1 text-sm text-muted">{user.email}</p>
          </div>
          <form action={logoutAction}>
            <button className="btn btn-outline btn-sm">Выйти</button>
          </form>
        </div>

        <section>
          <h2 className="mb-4 text-2xl">Мои закупки</h2>
          {views.length > 0 && (
            <div className="mb-6 grid gap-3 sm:grid-cols-2">
              {views.map((v) => (
                <Link key={v!.c.id} href={`/campaigns/${v!.c.slug}`} className="card space-y-2 p-4 transition hover:border-olive">
                  <p className="font-medium leading-snug">{v!.c.title}</p>
                  <ProgressBar percent={v!.percent} reached={v!.goalReached} />
                  <p className="text-xs text-muted">{v!.progressText}</p>
                </Link>
              ))}
            </div>
          )}
          <OrderList items={active} empty="Активных заказов пока нет. Присоединяйтесь к закупкам в каталоге." />
          {all.length > active.length && (
            <Link href="/account/orders" className="mt-4 inline-block text-sm font-semibold text-olive hover:underline">История заказов →</Link>
          )}
        </section>
      </div>

      <aside>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-2xl">Уведомления</h2>
          {unread > 0 && (
            <form action={markNotificationsReadAction}>
              <button className="text-sm text-olive hover:underline">Прочитать все</button>
            </form>
          )}
        </div>
        {notes.length ? (
          <ul className="space-y-3">
            {notes.map((n) => (
              <li key={n.id} className={`card p-4 text-sm ${n.readAt ? "" : "border-olive"}`}>
                <p className="font-semibold">{n.link ? <Link href={n.link} className="hover:text-olive">{n.title}</Link> : n.title}</p>
                {n.body && <p className="mt-1 whitespace-pre-line text-muted">{n.body}</p>}
                <p className="mt-2 text-xs text-muted">{formatDate(n.createdAt, true)}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="card p-6 text-center text-sm text-muted">Пока ничего нового.</p>
        )}
        <Link href="/account/profile" className="mt-4 inline-block text-sm text-olive hover:underline">Настройки уведомлений →</Link>
      </aside>
    </div>
  );
}
