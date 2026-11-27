import { eq } from "drizzle-orm";
import { db } from "@/db";
import { addresses } from "@/db/schema";
import { addAddressAction, deleteAddressAction } from "@/app/actions/user";
import { requireUser } from "@/lib/auth";
import { DELIVERY_METHODS } from "@/lib/constants";
import ActionForm from "@/components/ActionForm";

export const dynamic = "force-dynamic";

export default async function AddressesPage() {
  const user = await requireUser();
  const list = await db.select().from(addresses).where(eq(addresses.userId, user.id));
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section>
        <h1 className="mb-4 text-3xl">Адреса</h1>
        {list.length ? (
          <ul className="space-y-3">
            {list.map((a) => (
              <li key={a.id} className="card flex items-start justify-between gap-4 p-4">
                <div>
                  <p className="font-semibold">{a.label} <span className="badge ml-2">{DELIVERY_METHODS[a.kind as keyof typeof DELIVERY_METHODS] ?? a.kind}</span></p>
                  <p className="mt-1 text-sm text-muted">{a.value}</p>
                </div>
                <form action={deleteAddressAction}>
                  <input type="hidden" name="id" value={a.id} />
                  <button className="text-sm text-muted hover:text-ink" aria-label="Удалить">Удалить</button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="card p-6 text-sm text-muted">Сохранённых адресов нет.</p>
        )}
      </section>
      <section className="card h-fit p-6">
        <h2 className="text-2xl">Новый адрес</h2>
        <ActionForm action={addAddressAction} submit="Добавить" className="mt-4 space-y-4">
          <div>
            <label className="label" htmlFor="label">Название</label>
            <input id="label" name="label" placeholder="Дом, работа, ПВЗ у дома" required className="input" />
          </div>
          <div>
            <label className="label" htmlFor="kind">Способ получения</label>
            <select id="kind" name="kind" className="input" defaultValue="pvz">
              {Object.entries(DELIVERY_METHODS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="value">Адрес</label>
            <textarea id="value" name="value" required className="input" />
          </div>
        </ActionForm>
      </section>
    </div>
  );
}
