import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { getUser, isStaff } from "@/lib/auth";

export const dynamic = "force-dynamic";

const TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export async function POST(req: Request) {
  const user = await getUser();
  if (!isStaff(user)) return Response.json({ error: "Нет доступа" }, { status: 403 });
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Файл не передан" }, { status: 400 });
  const ext = TYPES[file.type];
  if (!ext) return Response.json({ error: "Допустимы JPG, PNG, WebP, GIF" }, { status: 400 });
  if (file.size > 8 * 1024 * 1024) return Response.json({ error: "Файл больше 8 МБ" }, { status: 400 });
  const dir = path.join(process.cwd(), "uploads");
  await mkdir(dir, { recursive: true });
  const name = `${Date.now()}-${randomBytes(4).toString("hex")}.${ext}`;
  await writeFile(path.join(dir, name), Buffer.from(await file.arrayBuffer()));
  return Response.json({ url: `/api/uploads/${name}` });
}
