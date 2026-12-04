import { getUser, isStaff } from "@/lib/auth";
import { detectImageType, saveImage } from "@/lib/storage";

export const dynamic = "force-dynamic";

// Vercel принимает тело запроса не больше 4,5 МБ, поэтому лимит чуть ниже.
// Крупные фото браузер уменьшает сам перед отправкой (см. ImageField).
const MAX_BYTES = 4 * 1024 * 1024;

export async function POST(req: Request) {
  const user = await getUser();
  if (!isStaff(user)) return Response.json({ error: "Нет доступа" }, { status: 403 });
  let file: FormDataEntryValue | null;
  try {
    file = (await req.formData()).get("file");
  } catch {
    return Response.json({ error: "Не удалось прочитать файл. Возможно, он слишком большой." }, { status: 400 });
  }
  if (!(file instanceof File)) return Response.json({ error: "Файл не передан" }, { status: 400 });
  if (file.size > MAX_BYTES) return Response.json({ error: "Файл больше 4 МБ" }, { status: 400 });
  const buf = Buffer.from(await file.arrayBuffer());
  const detectedType = detectImageType(buf);
  if (!detectedType) {
    const head = buf.subarray(0, 12).toString("hex");
    return Response.json({ error: `Файл не распознан как изображение (type=${file.type || "empty"}, head=${head})` }, { status: 400 });
  }
  try {
    const url = await saveImage(buf, detectedType);
    return Response.json({ url });
  } catch (e) {
    if (e instanceof Error && e.message === "STORAGE_NOT_CONFIGURED") {
      return Response.json({ error: "Хранилище изображений не настроено (переменные YC_S3_*)" }, { status: 500 });
    }
    console.error("upload failed", e);
    const code = e instanceof Error ? e.name : "unknown";
    return Response.json({ error: `Не удалось сохранить файл в хранилище (${code}). Проверьте ключ, имя бакета и роль storage.editor.` }, { status: 500 });
  }
}
