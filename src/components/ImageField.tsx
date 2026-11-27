"use client";

import { useRef, useState } from "react";

/** Поле со ссылками на изображения + загрузка файлов с устройства. multiline: по одной ссылке на строку. */
export default function ImageField({
  name,
  label,
  defaultValue = "",
  multiline,
}: {
  name: string;
  label: string;
  defaultValue?: string;
  multiline?: boolean;
}) {
  const [value, setValue] = useState(defaultValue);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const input = useRef<HTMLInputElement>(null);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setErr("");
    let next = value;
    for (const f of Array.from(files)) {
      const fd = new FormData();
      fd.append("file", f);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const j = await res.json();
      if (!res.ok) {
        setErr(j.error ?? "Ошибка загрузки");
        break;
      }
      next = multiline ? (next ? next + "\n" : "") + j.url : j.url;
    }
    setValue(next);
    setBusy(false);
    if (input.current) input.current.value = "";
  }

  const urls = value.split(/\n/).map((s) => s.trim()).filter(Boolean);
  return (
    <div>
      <label className="label">{label}</label>
      {multiline ? (
        <textarea name={name} value={value} onChange={(e) => setValue(e.target.value)} className="input" rows={4} placeholder="Ссылки на изображения, по одной в строке" />
      ) : (
        <input name={name} value={value} onChange={(e) => setValue(e.target.value)} className="input" placeholder="Ссылка на изображение" />
      )}
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <input ref={input} type="file" accept="image/*" multiple={multiline} className="hidden" onChange={(e) => upload(e.target.files)} />
        <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? "Загрузка…" : "Загрузить файл"}
        </button>
        {urls.slice(0, 6).map((u) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={u} src={u} alt="" className="h-12 w-12 rounded-lg object-cover" />
        ))}
      </div>
      {err && <p className="mt-1 text-sm text-[#8a3a28]">{err}</p>}
    </div>
  );
}
