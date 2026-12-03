"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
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

type CartEntry = {
  key: string;
  itemId: number;
  title: string;
  variant: string;
  price: number;
  qty: number;
  image: string | null;
};

type Props = {
  campaignId: number;
  slug: string;
  items: CheckoutItem[];
  sections: { id: number; name: string }[];
  focusItemId?: number;
  deliveryMethods: string[];
  userName: string;
  userPhone: string;
  addresses: { id: number; label: string; value: string; kind: string }[];
};

const MAX_QTY = 99;
const keyOf = (itemId: number, vi: number) => `${itemId}__${vi}`;

export default function CheckoutForm(p: Props) {
  const storageKey = `soobcha_cart_${p.slug}`;
  const [loaded, setLoaded] = useState(false);
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [method, setMethod] = useState(p.deliveryMethods[0] ?? "pickup");
  const [address, setAddress] = useState("");

  useEffect(() => {
    let initial: CartEntry[] = [];
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          initial = parsed.filter(
            (entry) =>
              entry &&
              typeof entry.itemId === "number" &&
              typeof entry.qty === "number" &&
              entry.qty > 0 &&
              p.items.some((it) => it.id === entry.itemId),
          );
        }
      }
    } catch {
      // игнорируем ошибки localStorage
    }

    if (!initial.length && p.focusItemId) {
      const focused = p.items.find((i) => i.id === p.focusItemId);
      if (focused) {
        const firstVariant = focused.variants[0] ?? "";
        initial = [
          {
            key: `${focused.id}::${firstVariant}`,
            itemId: focused.id,
            title: focused.title,
            variant: firstVariant,
            price: focused.price,
            qty: 1,
            image: focused.image,
          },
        ];
      }
    }

    setCart(initial);
    setLoaded(true);
  }, [storageKey, p.items, p.focusItemId]);

  function updateCart(next: CartEntry[]) {
    setCart(next);
    try {
      if (next.length) {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } else {
        localStorage.removeItem(storageKey);
      }
    } catch {
      // игнорируем
    }
  }

  function changeQty(key: string, delta: number) {
    const next = cart
      .map((entry) =>
        entry.key === key
          ? { ...entry, qty: Math.min(MAX_QTY, Math.max(0, entry.qty + delta)) }
          : entry,
      )
      .filter((entry) => entry.qty > 0);
    updateCart(next);
  }

  function handleFormSubmit() {
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // игнорируем
    }
  }

  // Переводим позиции корзины в формат qty__${itemId}__${variantIndex}, который ждёт сервер
  const qtyBySlot = new Map<string, number>();
  let total = 0;
  let units = 0;

  for (const entry of cart) {
    const item = p.items.find((i) => i.id === entry.itemId);
    if (!item) continue;

    let vi = -1;
    if (item.variants.length > 0) {
      const foundIdx = item.variants.findIndex((v) => v === entry.variant);
      vi = foundIdx >= 0 ? foundIdx : 0;
    }

    const slotKey = keyOf(item.id, vi);
    qtyBySlot.set(slotKey, (qtyBySlot.get(slotKey) ?? 0) + entry.qty);
    total += entry.price * entry.qty;
    units += entry.qty;
  }

  const selectedSlots = Array.from(qtyBySlot.entries()).map(([k, q]) => ({ k, q }));

  if (!loaded) {
    return (
      <div className="card p-6 text-sm text-muted">
        Загружаем выбранные товары…
      </div>
    );
  }

  if (!cart.length) {
    return (
      <div className="card space-y-4 p-6">
        <h2 className="text-xl">В корзине пока нет товаров</h2>
        <p className="text-sm text-muted">
          Вернитесь на страницу закупки, нажмите на нужный товар, выберите количество и добавьте его в корзину.
        </p>
        <Link href={`/campaigns/${p.slug}#catalog`} className="btn btn-primary">
          ← Выбрать товары в закупке
        </Link>
      </div>
    );
  }

  return (
    <div onSubmitCapture={handleFormSubmit}>
      <ActionForm
        action={placeOrderAction}
        submit={`Подтвердить участие · ${formatMoney(total)}`}
        submitClass="btn btn-primary w-full"
      >
        <input type="hidden" name="campaignId" value={p.campaignId} />
        <input type="hidden" name="slug" value={p.slug} />
        {selectedSlots.map(({ k, q }) => (
          <input key={k} type="hidden" name={`qty__${k}`} value={q} />
        ))}

        <section className="card space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl">1. Ваш заказ ({units} шт.)</h2>
            <Link href={`/campaigns/${p.slug}#catalog`} className="text-sm font-medium text-olive hover:underline">
              + Добавить ещё товары
            </Link>
          </div>

          <div className="divide-y divide-line">
            {cart.map((entry) => {
              const item = p.items.find((i) => i.id === entry.itemId);
              const img = entry.image ?? item?.image ?? null;

              return (
                <div key={entry.key} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {img && <img src={img} alt="" className="h-14 w-14 shrink-0 rounded-lg object-cover" />}
                    <div className="min-w-0 flex-1">
                      <p className="font-medium leading-snug">{entry.title}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        {entry.variant ? `${entry.variant} · ` : ""}
                        {formatMoney(entry.price)} за шт.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Меньше: ${entry.title}`}
                      onClick={() => changeQty(entry.key, -1)}
                      className="grid h-9 w-9 place-items-center rounded-full border border-line hover:border-ink"
                    >
                      −
                    </button>
                    <span className="w-8 text-center text-sm font-semibold">{entry.qty}</span>
                    <button
                      type="button"
                      aria-label={`Больше: ${entry.title}`}
                      onClick={() => changeQty(entry.key, 1)}
                      className="grid h-9 w-9 place-items-center rounded-full border border-line hover:border-ink"
                    >
                      +
                    </button>
                    <span className="ml-2 w-24 text-right text-sm font-semibold">
                      {formatMoney(entry.price * entry.qty)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between border-t border-line pt-3 text-sm">
            <span className="text-muted">Итого товаров: {units} шт.</span>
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
    </div>
  );
}
