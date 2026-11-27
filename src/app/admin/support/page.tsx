import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { supportTickets, users } from "@/db/schema";
import { replyTicketAction } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AdminSupport() {
  await requireAdmin();
  const list = await db
    .select({ t: supportTickets, name: users.name, email: users.email })
    .from(supportTickets)
    .innerJoin(users, eq(users.id, supportTickets.userId))
    .orderBy(desc(supportTickets.createdAt));
  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="mb-2 text-3xl md:text-4xl">Обращения</h1>
      {list.map(({ t, name, email }) => (
        <div key={t.id} className="card p-5 text-sm">
          <div className="flex flex-wrap justify-between gap-2">
            <p className="font-semibold">{t.subject}</p>
            <span className={`badge ${t.status === "open" ? "badge-olive" : ""}`}>{t.status === "open" ? "Открыто" : "Отвечено"}</span>
          </div>
          <p className="text-xs text-muted">{name} · {email} · {formatDate(t.createdAt, true)}{t.orderNumber ? ` · заказ ${t.orderNumber}` : ""}</p>
          <p className="mt-2">{t.message}</p>
          {t.reply ? (
            <p className="mt-3 rounded-xl bg-beige/60 p-3"><strong>Ответ:</strong> {t.reply}</p>
          ) : (
            <form action={replyTicketAction} className="mt-3 space-y-2">
              <input type="hidden" name="id" value={t.id} />
              <textarea name="reply" required className="input" placeholder="Ответ покупателю" />
              <button className="btn btn-primary btn-sm">Ответить</button>
            </form>
          )}
        </div>
      ))}
      {!list.length && <p className="card p-6 text-sm text-muted">Обращений нет.</p>}
    </div>
  );
}
