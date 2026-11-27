import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { supportTickets } from "@/db/schema";
import { createTicketAction } from "@/app/actions/user";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import ActionForm from "@/components/ActionForm";

export const dynamic = "force-dynamic";

export default async function SupportPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const user = await requireUser();
  const { order } = await searchParams;
  const tickets = await db.select().from(supportTickets).where(eq(supportTickets.userId, user.id)).orderBy(desc(supportTickets.createdAt));
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section className="card h-fit p-6">
        <h1 className="text-2xl">Обращение в поддержку</h1>
        <ActionForm action={createTicketAction} submit="Отправить" className="mt-4 space-y-4">
          <div>
            <label className="label" htmlFor="orderNumber">Номер заказа (если есть)</label>
            <input id="orderNumber" name="orderNumber" defaultValue={order ?? ""} className="input" />
          </div>
          <div>
            <label className="label" htmlFor="subject">Тема</label>
            <input id="subject" name="subject" required className="input" />
          </div>
          <div>
            <label className="label" htmlFor="message">Сообщение</label>
            <textarea id="message" name="message" required className="input" />
          </div>
        </ActionForm>
      </section>
      <section>
        <h2 className="mb-4 text-2xl">Мои обращения</h2>
        {tickets.length ? (
          <ul className="space-y-3">
            {tickets.map((t) => (
              <li key={t.id} className="card p-4 text-sm">
                <div className="flex justify-between gap-2">
                  <p className="font-semibold">{t.subject}</p>
                  <span className="badge">{t.status === "open" ? "Открыто" : "Отвечено"}</span>
                </div>
                <p className="mt-1 text-muted">{t.message}</p>
                {t.reply && <p className="mt-3 rounded-xl bg-beige/60 p-3"><strong>Ответ:</strong> {t.reply}</p>}
                <p className="mt-2 text-xs text-muted">{formatDate(t.createdAt, true)}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="card p-6 text-sm text-muted">Обращений пока нет.</p>
        )}
      </section>
    </div>
  );
}
