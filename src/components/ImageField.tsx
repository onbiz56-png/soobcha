"use client";

import { useRef, useState } from "react";
import { MAX_PRODUCT_IMAGES } from "@/lib/constants";

const MAX_SIDE = 2000;
const MAX_SERVER = 4 * 1024 * 1024;
export const MAX_PHOTOS = MAX_PRODUCT_IMAGES;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

async function render(bmp: ImageBitmap, maxSide: number, quality: number): Promise<Blob | null> {
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
}

async function normalizeAndShrink(file: File): Promise<File> {
  const needsConvert = !file.type || !ALLOWED_TYPES.has(file.type);
  if (!needsConvert && (file.type === "image/gif" || file.size < 1_000_000)) return file;
  try {
    const bmp = await createImageBitmap(file);
    let blob: Blob | null = null;
    for (const [side, q] of [[MAX_SIDE, 0.85], [1600, 0.78], [1200, 0.7], [900, 0.6]] as const) {
      blob = await render(bmp, side, q);
      if (blob && blob.type === "image/jpeg" && blob.size <= MAX_SERVER - 300_000) break;
    }
    if (!blob || blob.type !== "image/jpeg") return file;
    if (!needsConvert && blob.size >= file.size) return file;
    const baseName = file.name.replace(/\.\w+$/, "") || "photo";
    return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

async function uploadOne(file: File): Promise<string> {
  const f = await normalizeAndShrink(file);
  const contentType = f.type || "image/jpeg";
  let directFail = "";

  // 1. Пробуем прямую загрузку через подписанный URL (если доступна)
  try {
    const signRes = await fetch("/api/upload/sign", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: contentType, size: f.size }),
    });
    if (signRes.ok) {
      const sign = await signRes.json().catch(() => null);
      if (sign?.mode === "direct" && sign.uploadUrl && sign.url) {
        try {
          const put = await fetch(sign.uploadUrl, {
            method: "PUT",
            headers: { "content-type": contentType },
            body: f,
          });
          if (put.ok) return sign.url as string;
          directFail = `облако ответило ${put.status}`;
        } catch {
          directFail = "браузер не смог связаться с облаком";
        }
      }
    }
  } catch {
    // Игнорируем сбой sign и переходим к загрузке через сервер /api/upload
  }

  // 2. Загрузка через серверный маршрут /api/upload
  if (f.size > MAX_SERVER) {
    throw new Error(`Файл больше 4 МБ (${directFail || "выберите файл меньшего размера"}).`);
  }
  const fd = new FormData();
  fd.append("file", f);
  const res = await fetch("/api/upload", { method: "POST", body: fd });
  const j = await res.json().catch(() => ({
    error: res.status === 413 ? "Файл слишком большой" : `Ошибка загрузки (код ${res.status})`,
  }));
  if (!res.ok) throw new Error(j.error ?? "Ошибка загрузки");
  return j.url as string;
}

const parse = (v: string) => v.split(/\n/).map((s) => s.trim()).filter(Boolean);

export default function ImageField({
  name,
  label,
  defaultValue = "",
  multiline,
  max = MAX_PHOTOS,
  onChangeUrls,
}: {
  name: string;
  label: string;
  defaultValue?: string;
  multiline?: boolean;
  max?: number;
  onChangeUrls?: (urls: string[]) => void;
}) {
  const limit = multiline ? max : 1;
  const [urls, setUrls] = useState<string[]>(() => parse(defaultValue).slice(0, limit));
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [link, setLink] = useState("");
  const input = useRef<HTMLInputElement>(null);

  function updateUrls(updater: (prev: string[]) => string[]) {
    setUrls((prev) => {
      const next = updater(prev);
      onChangeUrls?.(next);
      return next;
    });
  }

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setErr("");
    const room = multiline ? limit - urls.length : 1;
    const picked = Array.from(files).slice(0, Math.max(room, 0));
    const skipped = files.length - picked.length;
    const added: string[] = [];
    const errors: string[] = [];
    for (let i = 0; i < picked.length; i++) {
      setBusy(`Загрузка ${i + 1} из ${picked.length}…`);
      try {
        added.push(await uploadOne(picked[i]));
      } catch (e) {
        errors.push(e instanceof Error ? e.message : "Ошибка загрузки");
        break;
      }
    }
    if (added.length) updateUrls((prev) => (multiline ? [...prev, ...added] : [added[0]]));
    if (!errors.length && skipped > 0) errors.push(`Можно загрузить не больше ${limit} фото — лишние пропущены`);
    setErr(errors[0] ?? "");
    setBusy("");
    if (input.current) input.current.value = "";
  }

  function addLink() {
    const u = link.trim();
    if (!u) return;
    if (!/^(https?:\/\/|\/)/.test(u)) return setErr("Ссылка должна начинаться с http:// или https://");
    if (multiline && urls.length >= limit) return setErr(`Не больше ${limit} фото`);
    setErr("");
    updateUrls((prev) => (multiline ? [...prev, u] : [u]));
    setLink("");
  }

  const remove = (i: number) => updateUrls((prev) => prev.filter((_, j) => j !== i));
  const makeFirst = (i: number) => updateUrls((prev) => [prev[i], ...prev.filter((_, j) => j !== i)]);
  const full = multiline && urls.length >= limit;

  return (
    <div>
      <label className="label">{label}</label>
      <input type="hidden" name={name} value={urls.join("\n")} />

      {urls.length > 0 && (
        <ul className="mb-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
          {urls.map((u, i) => (
            <li key={u + i} className="relative overflow-hidden rounded-lg border border-line bg-beige">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u} alt="" className="aspect-square w-full object-cover" />
              {multiline && i === 0 && <span className="absolute left-1 top-1 rounded bg-white/90 px-1.5 py-0.5 text-[10px]">Главное</span>}
              <div className="absolute inset-x-0 bottom-0 flex justify-between gap-1 bg-white/85 p-1">
                {multiline && i > 0 ? (
                  <button type="button" onClick={() => makeFirst(i)} className="text-[11px] underline">Главным</button>
                ) : (
                  <span />
                )}
                <button type="button" onClick={() => remove(i)} className="text-[11px] text-[#8a3a28] underline">Удалить</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <input ref={input} type="file" accept="image/*" multiple={multiline} className="hidden" onChange={(e) => upload(e.target.files)} />
        <button type="button" className="btn btn-outline btn-sm" disabled={!!busy || full} onClick={() => input.current?.click()}>
          {busy || (multiline ? "Загрузить фото" : urls.length ? "Заменить фото" : "Загрузить фото")}
        </button>
        {multiline && <span className="text-xs text-muted">{urls.length} из {limit}{full ? " — лимит достигнут" : ""}</span>}
      </div>

      <div className="mt-2 flex flex-wrap gap-2">
        <input
          value={link}
          onChange={(e) => setLink(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addLink();
            }
          }}
          className="input !min-h-10 min-w-0 flex-1"
          placeholder="или вставьте ссылку на изображение"
          disabled={full}
        />
        <button type="button" className="btn btn-outline btn-sm" onClick={addLink} disabled={full}>Добавить ссылку</button>
      </div>
      {err && <p className="mt-1 text-sm text-[#8a3a28]">{err}</p>}
    </div>
  );
}
