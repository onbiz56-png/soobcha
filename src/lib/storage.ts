import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { detectImageType, matchesImageSignature } from "./image-signatures";

export { detectImageType, matchesImageSignature } from "./image-signatures";

const ENDPOINT = "https://storage.yandexcloud.net";
const REGION = "ru-central1";

export const EXT_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/heic": "heic",
  "image/heif": "heif",
  "image/avif": "avif",
  "image/bmp": "bmp",
};

export function isStorageConfigured() {
  return !!(process.env.YC_S3_ACCESS_KEY_ID && process.env.YC_S3_SECRET_ACCESS_KEY && process.env.YC_S3_BUCKET);
}

let client: S3Client | null = null;
function s3() {
  client ??= new S3Client({
    region: REGION,
    endpoint: ENDPOINT,
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: {
      accessKeyId: process.env.YC_S3_ACCESS_KEY_ID!,
      secretAccessKey: process.env.YC_S3_SECRET_ACCESS_KEY!,
    },
  });
  return client;
}

/** Сохраняет изображение и возвращает постоянную ссылку на него */
export async function saveImage(buf: Buffer, type: string): Promise<string> {
  if (!matchesImageSignature(buf, type)) throw new Error("IMAGE_TYPE_MISMATCH");
  const resolvedType = detectImageType(buf)!;
  const ext = EXT_BY_TYPE[resolvedType];
  if (!ext) throw new Error("UNSUPPORTED_IMAGE");
  const name = `${Date.now()}-${randomBytes(6).toString("hex")}.${ext}`;

  if (isStorageConfigured()) {
    const bucket = process.env.YC_S3_BUCKET!;
    const key = `uploads/${name}`;
    await s3().send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: buf,
        ContentType: resolvedType,
        CacheControl: "public, max-age=31536000, immutable",
      }),
    );
    return publicUrl(key);
  }

  if (process.env.VERCEL) throw new Error("STORAGE_NOT_CONFIGURED");
  const dir = path.join(process.cwd(), "uploads");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), buf);
  return `/api/uploads/${name}`;
}

function publicUrl(key: string) {
  const base = (process.env.YC_S3_PUBLIC_URL ?? `${ENDPOINT}/${process.env.YC_S3_BUCKET}`).replace(/\/+$/, "");
  return `${base}/${key}`;
}

const HINTS: Record<string, string> = {
  AccessDenied: "У ключа нет прав на запись в бакет. Назначьте сервисному аккаунту роль storage.editor на этот бакет или каталог.",
  InvalidAccessKeyId: "Идентификатор ключа неверный или ключ удалён. Создайте новый статический ключ и обновите YC_S3_ACCESS_KEY_ID.",
  SignatureDoesNotMatch: "Секретный ключ не подходит к идентификатору. Проверьте YC_S3_SECRET_ACCESS_KEY (без пробелов и кавычек).",
  NoSuchBucket: "Бакета с таким именем нет. Проверьте YC_S3_BUCKET.",
  CredentialsProviderError: "Ключи не заданы.",
};

export async function diagnoseStorage() {
  const out: Record<string, unknown> = {
    vercel: !!process.env.VERCEL,
    env: {
      YC_S3_ACCESS_KEY_ID: !!process.env.YC_S3_ACCESS_KEY_ID,
      YC_S3_SECRET_ACCESS_KEY: !!process.env.YC_S3_SECRET_ACCESS_KEY,
      YC_S3_BUCKET: process.env.YC_S3_BUCKET ? "задан" : false,
    },
  };
  if (!isStorageConfigured()) {
    out.result = "ОШИБКА: не заданы переменные YC_S3_* (или сайт не пересобран после их добавления)";
    return out;
  }
  const bucket = process.env.YC_S3_BUCKET!;
  const key = `uploads/_diagnose-${Date.now()}.txt`;
  try {
    await s3().send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: "ok", ContentType: "text/plain" }));
    out.write = "OK: файл записан в бакет";
  } catch (e) {
    const name = e instanceof Error ? e.name : "unknown";
    out.write = `ОШИБКА записи: ${name}`;
    out.hint = HINTS[name] ?? (e instanceof Error ? e.message : "Неизвестная ошибка");
    out.result = "Загрузка не работает: сервер не может записать файл в облако";
    return out;
  }
  try {
    const res = await fetch(publicUrl(key), { cache: "no-store" });
    out.publicRead = res.ok ? "OK: файл открывается по публичной ссылке" : `ОШИБКА: публичная ссылка отвечает ${res.status}`;
    if (!res.ok) out.hint = "Бакет не открыт на чтение. В Яндекс Облаке у бакета включите «Доступ на чтение объектов: Публичный».";
    out.result = res.ok ? "Хранилище работает. Если фото не грузится в браузере, причина, скорее всего, в CORS бакета." : "Запись работает, но фото не будут открываться на сайте";
  } catch {
    out.publicRead = "не удалось проверить";
  }
  try {
    await s3().send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  } catch {
    // игнорируем
  }
  return out;
}
