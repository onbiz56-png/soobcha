import {
  generateTelegramCodeAction,
  unlinkTelegramAction,
  updateNotificationsAction,
  updateProfileAction,
} from "@/app/actions/user";
import { requireUser } from "@/lib/auth";
import ActionForm from "@/components/ActionForm";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await requireUser();
  const botName = process.env.TELEGRAM_BOT_USERNAME;
  const check = "h-4 w-4 accent-[#73765d]";
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section className="card p-6">
        <h1 className="text-2xl">Профиль</h1>
        <ActionForm action={updateProfileAction} submit="Сохранить" className="mt-5 space-y-4">
          <div>
            <label className="label" htmlFor="name">Имя</label>
            <input id="name" name="name" defaultValue={user.name} required className="input" />
          </div>
          <div>
            <label className="label" htmlFor="email">Электронная почта</label>
            <input id="email" value={user.email} disabled className="input opacity-70" readOnly />
          </div>
          <div>
            <label className="label" htmlFor="phone">Телефон</label>
            <input id="phone" name="phone" type="tel" defaultValue={user.phone} className="input" />
          </div>
          <div>
            <label className="label" htmlFor="maxContact">MAX (номер телефона или ник)</label>
            <input id="maxContact" name="maxContact" defaultValue={user.maxContact ?? ""} className="input" />
          </div>
        </ActionForm>
      </section>

      <div className="space-y-8">
        <section className="card p-6">
          <h2 className="text-2xl">Уведомления</h2>
          <p className="mt-1 text-sm text-muted">Важные уведомления по заказам и рекламные рассылки настраиваются отдельно.</p>
          <ActionForm action={updateNotificationsAction} submit="Сохранить настройки" className="mt-5 space-y-3">
            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" name="notifyOrders" defaultChecked={user.notifyOrders} className={check} /> Важное по заказам (оплата, статусы, возвраты)
            </label>
            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" name="notifyMarketing" defaultChecked={user.notifyMarketing} className={check} /> Новые закупки и акции
            </label>
            <div className="border-t border-line pt-3 text-sm font-semibold">Каналы доставки</div>
            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" name="notifyTelegram" defaultChecked={user.notifyTelegram} className={check} /> Telegram
            </label>
            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" name="notifyMax" defaultChecked={user.notifyMax} className={check} /> MAX
            </label>
          </ActionForm>
        </section>

        <section className="card p-6">
          <h2 className="text-2xl">Telegram</h2>
          {user.telegramChatId ? (
            <>
              <p className="mt-2 text-sm">Telegram подключён — уведомления приходят в бот.</p>
              <form action={unlinkTelegramAction} className="mt-4">
                <button className="btn btn-outline btn-sm">Отключить</button>
              </form>
            </>
          ) : user.telegramLinkCode ? (
            <div className="mt-2 space-y-2 text-sm">
              <p>Отправьте боту команду:</p>
              <code className="block rounded-xl bg-beige px-4 py-3">/start {user.telegramLinkCode}</code>
              {botName ? (
                <a className="btn btn-primary btn-sm" href={`https://t.me/${botName}?start=${user.telegramLinkCode}`} target="_blank" rel="noreferrer">Открыть бота</a>
              ) : (
                <p className="text-muted">Бот ещё не настроен администратором.</p>
              )}
            </div>
          ) : (
            <>
              <p className="mt-2 text-sm text-muted">Получайте статусы заказов и реквизиты в Telegram.</p>
              <form action={generateTelegramCodeAction} className="mt-4">
                <button className="btn btn-outline btn-sm">Подключить Telegram</button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
