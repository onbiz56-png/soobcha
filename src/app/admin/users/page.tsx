import { desc } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { setUserRoleAction } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { ROLES } from "@/lib/constants";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AdminUsers() {
  const me = await requireAdmin();
  const list = await db.select().from(users).orderBy(desc(users.createdAt));
  return (
    <div>
      <h1 className="mb-6 text-3xl md:text-4xl">Пользователи</h1>
      <div className="card table-wrap">
        <table className="table">
          <thead><tr><th>Имя</th><th>Контакты</th><th>Мессенджеры</th><th>Регистрация</th><th>Роль</th></tr></thead>
          <tbody>
            {list.map((u) => (
              <tr key={u.id}>
                <td className="font-medium">{u.name}</td>
                <td><p>{u.email}</p><p className="text-xs text-muted">{u.phone}</p></td>
                <td className="text-xs">{u.telegramChatId ? "Telegram ✓" : "—"} {u.maxContact ? `MAX: ${u.maxContact}` : ""}</td>
                <td className="whitespace-nowrap">{formatDate(u.createdAt)}</td>
                <td>
                  {u.id === me.id ? (
                    <span className="badge">{ROLES[u.role as keyof typeof ROLES]} (вы)</span>
                  ) : (
                    <form action={setUserRoleAction} className="flex items-center gap-2">
                      <input type="hidden" name="id" value={u.id} />
                      <select name="role" defaultValue={u.role} className="input !min-h-9 !w-auto !py-1 text-sm">
                        {Object.entries(ROLES).map(([k, v]) => (
                          <option key={k} value={k}>{v}</option>
                        ))}
                      </select>
                      <button className="btn btn-outline btn-sm">ОК</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
