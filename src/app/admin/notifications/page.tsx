import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { campaigns } from "@/db/schema";
import { broadcastAction } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/auth";
import ActionForm from "@/components/ActionForm";

export const dynamic = "force-dynamic";

export default async function AdminNotifications() {
  await requireAdmin();
  const list = await db.select({ id: campaigns.id, title: campaigns.title }).from(campaigns).where(inArray(campaigns.status, ["open", "goal_reached", "supplier", "in_transit", "ready", "scheduled"]));
  const tg = !!process.env.TELEGRAM_BOT_TOKEN;
  return (
    <div className="max-w-2xl">
      <h1 className="mb-2 text-3xl md:text-4xl">Рассылки</h1>
      <p className="mb-6 text-sm text-muted">
        Уведомления приходят в личный кабинет{tg ? " и в Telegram" : ""}. Канал Telegram: {tg ? "подключён" : "не настроен (задайте TELEGRAM_BOT_TOKEN, TELEGRAM_BOT_USERNAME)"}. Канал MAX: подготовлен, отправка подключается после выбора провайдера.
      </p>
      <div className="card p-6">
        <ActionForm action={broadcastAction} submit="Отправить" className="space-y-4">
          <div>
            <label className="label" htmlFor="audience">Кому</label>
            <select id="audience" name="audience" className="input">
              <option value="all">Всем пользователям</option>
              {list.map((c) => (
                <option key={c.id} value={`campaign:${c.id}`}>Участникам: {c.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="kind">Тип</label>
            <select id="kind" name="kind" className="input">
              <option value="order">Важное по закупке / заказу</option>
              <option value="marketing">Рекламное (только согласившимся)</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="title">Заголовок</label>
            <input id="title" name="title" required className="input" />
          </div>
          <div>
            <label className="label" htmlFor="body">Текст</label>
            <textarea id="body" name="body" rows={4} className="input" />
          </div>
        </ActionForm>
      </div>
    </div>
  );
}
