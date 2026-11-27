import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, users } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AdminLogs() {
  await requireAdmin();
  const rows = await db
    .select({ l: auditLogs, actor: users.name })
    .from(auditLogs)
    .leftJoin(users, eq(users.id, auditLogs.actorId))
    .orderBy(desc(auditLogs.createdAt))
    .limit(200);
  return (
    <div>
      <h1 className="mb-6 text-3xl md:text-4xl">Журнал действий</h1>
      <div className="card table-wrap">
        <table className="table">
          <thead><tr><th>Время</th><th>Кто</th><th>Действие</th><th>Объект</th><th>Детали</th></tr></thead>
          <tbody>
            {rows.map(({ l, actor }) => (
              <tr key={l.id}>
                <td className="whitespace-nowrap">{formatDate(l.createdAt, true)}</td>
                <td>{actor ?? "Система"}</td>
                <td className="font-medium">{l.action}</td>
                <td className="whitespace-nowrap text-xs text-muted">{l.entity} #{l.entityId}</td>
                <td className="text-xs">{l.details}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={5} className="text-center text-muted">Записей нет</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
