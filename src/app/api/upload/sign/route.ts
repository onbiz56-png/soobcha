import { getUser, isStaff } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * Оставлено для совместимости со старыми клиентами.
 * Прямые подписанные ссылки отключены: после них сервер не мог проверить содержимое и реальный размер.
 */
export async function POST() {
  const user = await getUser();
  if (!isStaff(user)) return Response.json({ error: "Нет доступа" }, { status: 403 });
  return Response.json({ mode: "server" });
}
