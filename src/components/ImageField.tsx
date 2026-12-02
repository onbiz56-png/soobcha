"use client";

import { useRef, useState } from "react";

const MAX_SIDE = 2000;
const MAX_SERVER = 4 * 1024 * 1024; // лимит Vercel на запрос к серверу — запасной путь
export const MAX_PHOTOS = 9;

/** Рисует картинку на canvas с заданным размером и качеством. JPEG — единственный формат, который одинаково сохраняют все браузеры, включая Safari на iPhone (WebP он не умеет) */
async function render(bmp: ImageBitmap, maxSide: number, quality: number): Promise<Blob | null> {
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // у JPEG нет прозрачности
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
}

/**
 * Уменьшает фото в браузере: быстрее загрузка, меньше места в облаке.
 * Крупные файлы сжимаются до размера, который проходит и через сервер (запасной путь без CORS).
 */
async function shrink(file: File): Promise<File> {
  if (file.type === "image/gif" || file.size < 1_000_000) return file;
  try {
    const bmp = await createImageBitmap(file);
    let blob: Blob | null = null;
    for (const [side, q] of [[MAX_SIDE, 0.85], [1600, 0.78], [1200, 0.7], [900, 0.6]] as const) {
      blob = await render(bmp, side, q);
      if (blob && blob.type === "image/jpeg" && blob.size <= MAX_SERVER - 300_000) break;
    }
    if (!blob || blob.type !== "image/jpeg" || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

/** Загрузка одного файла: сразу в Яндекс Облако по временной ссылке; при сбое — через сервер */
async function uploadOne(file: File): Promise<string> {
  const f = await shrink(file);
  const signRes = await fetch("/api/upload/sign", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ type: f.type, size: f.size }),
  });
  const sign = await signRes.json().catch(() => ({ error: "Ошибка загрузки" }));
  if (!signRes.ok) throw new Error(sign.error ?? "Ошибка загрузки");

  let directFail = "";
  if (sign.mode === "direct") {
    try {
      const put = await fetch(sign.uploadUrl, { method: "PUT", headers: { "content-type": f.type }, body: f });
      if (put.ok) return sign.url as string;
      directFail = `облако ответило ${put.status}`;
    } catch {
      directFail = "браузер не смог связаться с облаком (скорее всего, не настроен CORS у бакета)";
    }
  }
  if (f.size > MAX_SERVER) {
    throw new Error(`Не удалось загрузить в облако напрямую: ${directFail || "ошибка"}. Настройте CORS у бакета или выберите файл поменьше (до 4 МБ).`);
  }
  const fd = new FormData();
  fd.append("file", f);
  const res = await fetch("/api/upload", { method: "POST", body: fd });
  const j = await res.json().catch(() => ({ error: res.status === 413 ? "Файл слишком большой для загрузки через сервер" : `Ошибка загрузки (код ${res.status})` }));
  if (!res.ok) throw new Error(`${j.error ?? "Ошибка загрузки"}${directFail ? ` (прямая загрузка: ${directFail})` : ""}`);
  return j.url as string;
}

const parse = (v: string) => v.split(/\n/).map((s) => s.trim()).filter(Boolean);

/**
 * Загрузка изображений. multiline — до 9 фото (галерея с удалением и выбором главного),
 * иначе одно изображение. Значение уходит в форму скрытым полем: ссылки по одной в строке.
 */
export default function ImageField({
  name,
  label,
  defaultValue = "",
  multiline,
  max = MAX_PHOTOS,
}: {
  name: string;
  label: string;
  defaultValue?: string;
  multiline?: boolean;
  max?: number;
}) {
  const limit = multiline ? max : 1;
  const [urls, setUrls] = useState<string[]>(() => parse(defaultValue).slice(0, limit));
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [link, setLink] = useState("");
  const input = useRef<HTMLInputElement>(null);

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
    if (added.length) setUrls((prev) => (multiline ? [...prev, ...added] : [added[0]]));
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
    setUrls((prev) => (multiline ? [...prev, u] : [u]));
    setLink("");
  }

  const remove = (i: number) => setUrls((prev) => prev.filter((_, j) => j !== i));
  const makeFirst = (i: number) => setUrls((prev) => [prev[i], ...prev.filter((_, j) => j !== i)]);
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
                  <button type="button" onClick={() => makeFirst(i)} className="text-[11px] underline" aria-label="Сделать главным">Главным</button>
                ) : (
                  <span />
                )}
                <button type="button" onClick={() => remove(i)} className="text-[11px] text-[#8a3a28] underline" aria-label="Удалить фото">Удалить</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple={multiline} className="hidden" onChange={(e) => upload(e.target.files)} />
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
