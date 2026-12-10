"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { placeGlobalOrderAction } from "@/app/actions/user";
import { DELIVERY_METHODS } from "@/lib/constants";
import { formatMoney, formatWeight } from "@/lib/format";
import { CART_EVENT, cartTotal, cartWeight, clearGlobalCart, loadGlobalCart, type GlobalCartEntry } from "@/lib/cart";
import ActionForm from "./ActionForm";

export default function ShopCheckoutForm({
  deliveryMethods,
  userName,
  userPhone,
  addresses,
  commissionPercent,
}: {
  deliveryMethods: string[];
  userName: string;
  userPhone: string;
  addresses: { id: number; label: string; value: string; kind: string }[];
  commissionPercent: number;
}) {
  const [cart, setCart] = useState<GlobalCartEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [method, setMethod] = useState(deliveryMethods[0] ?? "pickup");
  const [address, setAddress] = useState("");

  useEffect(() => {
    const sync = () => {
      setCart(loadGlobalCart());
      setLoaded(true);
    };
    sync();
    window.addEventListener(CART_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CART_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  if (!loaded) return <div className="card p-6 text-sm text-muted">Загружаем корзину…</div>;
  if (!cart.length) {
    return (
      <div className="card p-8">
        <p className="text-lg">Корзина пуста</p>
        <Link href="/catalog" className="btn btn-primary mt-4">
          В каталог
        </Link>
      </div>
    );
  }

  const total = cartTotal(cart);
  const weight = cartWeight(cart);
  const base = commissionPercent > 0 ? Math.round(total / (1 + commissionPercent / 100)) : total;
  const commission = total - base;

  const byCampaign = new Map<string, GlobalCartEntry[]>();
  for (const e of cart) {
    const list = byCampaign.get(e.campaignSlug) ?? [];
    list.push(e);
    byCampaign.set(e.campaignSlug, list);
  }

  return (
    <div onSubmitCapture={() => clearGlobalCart()}>
      <ActionForm action={placeGlobalOrderAction} submit={`Подтвердить заказ · ${formatMoney(total)}`} submitClass="btn btn-primary w-full">
        {cart.map((e) => (
          <input
            key={e.key}
            type="hidden"
            name={`line__${e.campaignId}__${e.itemId}__${encodeURIComponent(e.variant)}`}
            value={e.qty}
          />
        ))}

        <section className="card space-y-4 p-5">
          <h2 className="text-xl">1. Ваш заказ</h2>
          {[...byCampaign.entries()].map(([slug, list]) => (
            <div key={slug} className="rounded-xl bg-beige/40 p-3">
              <p className="text-sm font-semibold">Закупка: {slug}</p>
              <ul className="mt-2 divide-y divide-line">
                {list.map((e) => (
                  <li key={e.key} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="min-w-0">
                      {e.title}
                      {e.variant ? ` (${e.variant})` : ""} × {e.qty}
                    </span>
                    <span className="shrink-0 font-semibold">{formatMoney(e.price * e.qty)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div className="space-y-1 border-t border-line pt-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted">Товары</span>
              <span>{formatMoney(base)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Комиссия организатора {commissionPercent}% (уже в цене)</span>
              <span>{formatMoney(commission)}</span>
            </div>
            {weight > 0 && (
              <div className="flex justify-between">
                <span className="text-muted">Вес</span>
                <span>{formatWeight(weight)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold">
              <span>Итого</span>
              <span>{formatMoney(total)}</span>
            </div>
          </div>
        </section>

        <section className="card space-y-4 p-5">
          <h2 className="text-xl">2. Получение</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {deliveryMethods.map((m) => (
              <label key={m} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm ${method === m ? "border-olive bg-beige/60" : "border-line"}`}>
                <input type="radio" name="deliveryMethod" value={m} checked={method === m} onChange={() => setMethod(m)} className="accent-[#73765d]" />
                {DELIVERY_METHODS[m as keyof typeof DELIVERY_METHODS] ?? m}
              </label>
            ))}
          </div>
          {method !== "pickup" && (
            <div>
              <label className="label" htmlFor="deliveryAddress">
                Адрес или пункт выдачи
              </label>
              {addresses.length > 0 && (
                <select className="input mb-2" value="" onChange={(e) => setAddress(e.target.value)} aria-label="Сохранённые адреса">
                  <option value="">Выбрать из сохранённых…</option>
                  {addresses.map((a) => (
                    <option key={a.id} value={a.value}>
                      {a.label} — {a.value}
                    </option>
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
              <label className="label" htmlFor="contactName">
                Имя получателя
              </label>
              <input id="contactName" name="contactName" defaultValue={userName} required className="input" />
            </div>
            <div>
              <label className="label" htmlFor="contactPhone">
                Телефон
              </label>
              <input id="contactPhone" name="contactPhone" type="tel" defaultValue={userPhone} required className="input" />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="comment">
              Комментарий
            </label>
            <textarea id="comment" name="comment" className="input" placeholder="Необязательно" />
          </div>
        </section>

        <div className="card space-y-3 p-5 text-sm">
          <p>
            <strong>Деньги сейчас не списываются.</strong> Оплата в 2 этапа: после стопа пришлём реквизиты для оплаты товара, затем выставим счёт за доставку (оплатить в течение 7 дней). Если стоп не будет набран — заказ отменится без оплаты.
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
