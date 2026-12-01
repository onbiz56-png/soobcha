import { getUser, isStaff } from "@/lib/auth";
import { diagnoseStorage } from "@/lib/storage";

export const dynamic = "force-dynamic";

/** Самопроверка загрузки фото: откройте /api/upload/diagnose, войдя в админку */
export async function GET() {
  const user = await getUser();
  if (!isStaff(user)) return Response.json({ error: "Нет доступа" }, { status: 403 });
  return new Response(JSON.stringify(await diagnoseStorage(), null, 2), {
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}
