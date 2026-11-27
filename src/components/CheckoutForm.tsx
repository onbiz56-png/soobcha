"use client";

import { useState } from "react";
import { placeOrderAction } from "@/app/actions/user";
import { DELIVERY_METHODS } from "@/lib/constants";
import { formatMoney } from "@/lib/format";
import ActionForm from "./ActionForm";

export type CheckoutItem = {
  id: number;
  sectionId: number | null;
  title: string;
  description: string;
  image: string | null;
  price: number;
  retailPrice: number | null;
  variantLabel: string;
  variants: string[];
};

type Props = {
  campaignId: number;
  slug: string;
  items: CheckoutItem[];
  sections: { id: number; name: string }[];
  /** товар, с которого покупатель пришёл из каталога закупки */
  focusItemId?: number;
  deliveryMethods: string[];
  userName: string;
  userPhone: string;
  addresses: { id: number; label: string; value: string; kind: string }[];
};

const MAX_QTY = 99;
const keyOf = (itemId: number, vi: number) => `${itemId}__${vi}`;

function Stepper({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" aria-label={`Меньше: ${label}`} className="btn btn-outline !min-h-10 !w-10 !px-0" onClick={() => onChange(Math.max(0, value - 1))}>−</button>
      <input
        aria-label={`Количество: ${label}`}
        type="number"
        min={0}
        max={MAX_QTY}
        value={value}
        onChange={(e) => onChange(Math.min(MAX_QTY, Math.max(0, Math.floor(Number(e.target.value)) || 0)))}
        className="input !min-h-10 !w-16 !px-2 text-center"
      />
      <button type="button" aria-label={`Больше: ${label}`} className="btn btn-outline !min-h-10 !w-10 !px-0" onClick={() => onChange(Math.min(MAX_QTY, value + 1))}>+</button>
    </div>
  );
}

export default function CheckoutForm(p: Props) {
  // количество по ключу «товар__вариант»; у товара без вариантов индекс варианта = -1
  const [qty, setQty] = useState<Record<string, number>>(() => {
    const f = p.items.find((i) => i.id === p.focusItemId);
    return f && !f.variants.length ? { [keyOf(f.id, -1)]: 1 } : {};
  });
  const [method, setMethod] = useState(p.deliveryMethods[0] ?? "pickup");
  const [address, setAddress] = useState("");
  const set = (k: string, n: number) => setQty((prev) => ({ ...prev, [k]: n }));

  const known = new Set(p.sections.map((x) => x.id));
  const groups: { id: number | null; name: string; items: CheckoutItem[] }[] = p.sections
    .map((x) => ({ id: x.id as number | null, name: x.name, items: p.items.filter((i) => i.sectionId === x.id) }))
    .filter((g) => g.items.length);
  const rest = p.items.filter((i) => i.sectionId == null || !known.has(i.sectionId));
  if (rest.length) groups.push({ id: null, name: "Другое", items: rest });

  let total = 0;
  let units = 0;
  const selected: { k: string; q: number }[] = [];
  for (const it of p.items) {
    const slots = it.variants.length ? it.variants.map((_, vi) => vi) : [-1];
    for (const vi of slots) {
      const k = keyOf(it.id, vi);
      const q = qty[k] ?? 0;
      if (q > 0) {
        total += it.price * q;
        units += q;
        selected.push({ k, q });
      }
    }
  }
  return (
    <ActionForm
      action={placeOrderAction}
      submit={units ? `Подтвердить участие · ${formatMoney(total)}` : "Выберите товары"}
      submitClass="btn btn-primary w-full"
    >
      <input type="hidden" name="campaignId" value={p.campaignId} />
      <input type="hidden" name="slug" value={p.slug} />
      {selected.map(({ k, q }) => (
        <input key={k} type="hidden" name={`qty__${k}`} value={q} />
      ))}

      <section className="card space-y-4 p-5">
        <h2 className="text-xl">1. Товары закупки</h2>
        <p className="text-sm text-muted">Укажите количество нужных позиций — можно выбрать несколько товаров в один заказ.</p>
        <div className="space-y-3">
          {groups.map((g) => (
            <div key={g.id ?? "none"} className="space-y-3">
              {groups.length > 1 && <h3 className="pt-1 text-base font-semibold">{g.name}</h3>}
          {g.items.map((it) => (
            <div key={it.id} id={`item-${it.id}`} className={`rounded-xl border p-3 ${it.id === p.focusItemId ? "border-olive bg-beige/40" : "border-line"}`}>
              <div className="flex gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {it.image && <img src={it.image} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" />}
                <div className="min-w-0 flex-1">
                  <p className="font-medium leading-snug">{it.title}</p>
                  <p className="mt-0.5 text-sm">
                    <span className="font-semibold">{formatMoney(it.price)}</span>
                    {it.retailPrice && it.retailPrice > it.price && <span className="ml-2 text-muted line-through">{formatMoney(it.retailPrice)}</span>}
                  </p>
                </div>
                {!it.variants.length && <Stepper value={qty[keyOf(it.id, -1)] ?? 0} onChange={(n) => set(keyOf(it.id, -1), n)} label={it.title} />}
              </div>
              {it.variants.length > 0 && (
                <div className="mt-3 divide-y divide-line border-t border-line">
                  <p className="pt-2 text-xs text-muted">{it.variantLabel}</p>
                  {it.variants.map((v, vi) => (
                    <div key={v} className="flex items-center justify-between gap-3 py-2">
                      <span className="text-sm">{v}</span>
                      <Stepper value={qty[keyOf(it.id, vi)] ?? 0} onChange={(n) => set(keyOf(it.id, vi), n)} label={`${it.title}, ${v}`} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between border-t border-line pt-3 text-sm">
          <span className="text-muted">Выбрано: {units} шт.</span>
          <span className="text-base font-semibold">{formatMoney(total)}</span>
        </div>
      </section>

      <section className="card space-y-4 p-5">
        <h2 className="text-xl">2. Получение</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {p.deliveryMethods.map((m) => (
            <label key={m} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm ${method === m ? "border-olive bg-beige/60" : "border-line"}`}>
              <input type="radio" name="deliveryMethod" value={m} checked={method === m} onChange={() => setMethod(m)} className="accent-[#73765d]" />
              {DELIVERY_METHODS[m as keyof typeof DELIVERY_METHODS] ?? m}
            </label>
          ))}
        </div>
        {method !== "pickup" && (
          <div>
            <label className="label" htmlFor="deliveryAddress">Адрес или пункт выдачи</label>
            {p.addresses.length > 0 && (
              <select className="input mb-2" value="" onChange={(e) => setAddress(e.target.value)} aria-label="Сохранённые адреса">
                <option value="">Выбрать из сохранённых…</option>
                {p.addresses.map((a) => (
                  <option key={a.id} value={a.value}>{a.label} — {a.value}</option>
                ))}
              </select>
            )}
            <textarea id="deliveryAddress" name="deliveryAddress" value={address} onChange={(e) => setAddress(e.target.value)} className="input" placeholder="Город, улица, дом / название пункта выдачи" />
            <p className="hint">Стоимость доставки до вас оплачивается отдельно и сообщается организатором.</p>
          </div>
        )}
        {method === "pickup" && <p className="text-sm text-muted">Адрес самовывоза пришлём в уведомлении, когда заказ будет готов.</p>}
      </section>

      <section className="card space-y-4 p-5">
        <h2 className="text-xl">3. Контакты</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="contactName">Имя получателя</label>
            <input id="contactName" name="contactName" defaultValue={p.userName} required className="input" />
          </div>
          <div>
            <label className="label" htmlFor="contactPhone">Телефон</label>
            <input id="contactPhone" name="contactPhone" type="tel" defaultValue={p.userPhone} required className="input" />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="comment">Комментарий</label>
          <textarea id="comment" name="comment" className="input" placeholder="Необязательно" />
        </div>
      </section>

      <div className="card space-y-3 p-5 text-sm">
        <p>
          <strong>Деньги сейчас не списываются.</strong> Когда закупка наберёт цель, мы пришлём реквизиты для оплаты. Если цель не будет набрана — заказ отменится без оплаты.
        </p>
        <label className="flex items-start gap-3">
          <input type="checkbox" name="terms" className="mt-1 h-4 w-4 accent-[#73765d]" />
          <span>
            Я согласен(на) с условиями закупки, <a href="/offer" target="_blank" className="text-olive underline">офертой</a> и{" "}
            <a href="/privacy" target="_blank" className="text-olive underline">политикой обработки персональных данных</a>.
          </span>
        </label>
      </div>
    </ActionForm>
  );
}
