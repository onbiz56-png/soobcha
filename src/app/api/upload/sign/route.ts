import { getUser, isStaff } from "@/lib/auth";
import { createDirectUpload, EXT_BY_TYPE } from "@/lib/storage";

export const dynamic = "force-dynamic";

const MAX_BYTES = 10 * 1024 * 1024;

/** Выдаёт сотруднику временную ссылку для прямой загрузки фото в Яндекс Облако */
export async function POST(req: Request) {
  const user = await getUser();
  if (!isStaff(user)) return Response.json({ error: "Нет доступа" }, { status: 403 });
  const body = (await req.json().catch(() => null)) as { type?: string; size?: number } | null;
  const type = body?.type ?? "";
  const size = Number(body?.size) || 0;
  if (!EXT_BY_TYPE[type]) return Response.json({ error: "Допустимы JPG, PNG, WebP, GIF" }, { status: 400 });
  if (size > MAX_BYTES) return Response.json({ error: "Файл больше 10 МБ" }, { status: 400 });
  try {
    const target = await createDirectUpload(type);
    if (!target) return Response.json({ mode: "server" });
    return Response.json({ mode: "direct", ...target });
  } catch (e) {
    if (e instanceof Error && e.message === "STORAGE_NOT_CONFIGURED") {
      return Response.json({ error: "Хранилище не настроено: добавьте переменные YC_S3_* в настройках Vercel и пересоберите сайт" }, { status: 500 });
    }
    console.error("sign failed", e);
    return Response.json({ error: "Не удалось подготовить загрузку в облако" }, { status: 500 });
  }
}
