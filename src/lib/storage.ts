import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

/**
 * Хранилище загруженных изображений.
 * Основное — Яндекс Object Storage (S3-совместимый API). Задаётся переменными:
 *   YC_S3_ACCESS_KEY_ID, YC_S3_SECRET_ACCESS_KEY, YC_S3_BUCKET
 *   YC_S3_PUBLIC_URL — необязательно: свой домен/CDN вместо https://storage.yandexcloud.net/<бакет>
 * Если переменные не заданы, при локальной разработке файлы пишутся в папку uploads/.
 * На Vercel (там нет постоянного диска) без настроенного хранилища загрузка отключена.
 */
const ENDPOINT = "https://storage.yandexcloud.net";
const REGION = "ru-central1";

export const EXT_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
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
    // новые версии SDK добавляют контрольные суммы, которых Яндекс может не принимать
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: {
      accessKeyId: process.env.YC_S3_ACCESS_KEY_ID!,
      secretAccessKey: process.env.YC_S3_SECRET_ACCESS_KEY!,
    },
  });
  return client;
}

/** Проверка реального содержимого файла, а не только заявленного типа: бакет публичный */
export function matchesImageSignature(buf: Buffer, type: string) {
  switch (type) {
    case "image/jpeg":
      return buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    case "image/png":
      return buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    case "image/gif":
      return buf.length > 6 && buf.subarray(0, 4).toString("ascii") === "GIF8";
    case "image/webp":
      return buf.length > 12 && buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP";
    default:
      return false;
  }
}

/** Сохраняет изображение и возвращает постоянную ссылку на него */
export async function saveImage(buf: Buffer, type: string): Promise<string> {
  const ext = EXT_BY_TYPE[type];
  const name = `${Date.now()}-${randomBytes(6).toString("hex")}.${ext}`;

  if (isStorageConfigured()) {
    const bucket = process.env.YC_S3_BUCKET!;
    const key = `uploads/${name}`;
    await s3().send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: buf,
        ContentType: type,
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

/**
 * Временная ссылка (5 минут), по которой браузер сам кладёт файл в бакет, минуя сервер.
 * Возвращает null, если облако не настроено (локальная разработка).
 */
export async function createDirectUpload(type: string): Promise<{ uploadUrl: string; url: string } | null> {
  if (!isStorageConfigured()) {
    if (process.env.VERCEL) throw new Error("STORAGE_NOT_CONFIGURED");
    return null;
  }
  const name = `${Date.now()}-${randomBytes(6).toString("hex")}.${EXT_BY_TYPE[type]}`;
  const key = `uploads/${name}`;
  const uploadUrl = await getSignedUrl(
    s3(),
    new PutObjectCommand({ Bucket: process.env.YC_S3_BUCKET!, Key: key, ContentType: type }),
    { expiresIn: 300 },
  );
  return { uploadUrl, url: publicUrl(key) };
}

const HINTS: Record<string, string> = {
  AccessDenied: "У ключа нет прав на запись в бакет. Назначьте сервисному аккаунту роль storage.editor на этот бакет или каталог.",
  InvalidAccessKeyId: "Идентификатор ключа неверный или ключ удалён. Создайте новый статический ключ и обновите YC_S3_ACCESS_KEY_ID.",
  SignatureDoesNotMatch: "Секретный ключ не подходит к идентификатору. Проверьте YC_S3_SECRET_ACCESS_KEY (без пробелов и кавычек).",
  NoSuchBucket: "Бакета с таким именем нет. Проверьте YC_S3_BUCKET.",
  CredentialsProviderError: "Ключи не заданы.",
};

/** Самопроверка хранилища: пробная запись файла в бакет и проверка публичного чтения */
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
    // пробный файл остаётся в бакете — не страшно
  }
  return out;
}
