"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CART_EVENT, cartCount, cartTotal, cartWeight, loadGlobalCart, removeFromGlobalCart, updateGlobalCartQty, type GlobalCartEntry } from "@/lib/cart";
import { formatMoney, formatWeight } from "@/lib/format";

export default function GlobalCartView({ commissionPercent }: { commissionPercent: number }) {
  const [cart, setCart] = useState<GlobalCartEntry[]>([]);
  const [loaded, setLoaded] = useState(false);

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
      <div className="card p-10 text-center">
        <h2 className="text-xl">Корзина пуста</h2>
        <p className="mt-2 text-sm text-muted">Выберите товары в каталоге — они попадут сюда.</p>
        <Link href="/catalog" className="btn btn-primary mt-5">
          Перейти в каталог
        </Link>
      </div>
    );
  }

  const total = cartTotal(cart);
  const count = cartCount(cart);
  const weight = cartWeight(cart);
  const base = commissionPercent > 0 ? Math.round(total / (1 + commissionPercent / 100)) : total;
  const commission = total - base;

  // Группировка по закупкам для подсказки
  const byCampaign = new Map<string, GlobalCartEntry[]>();
  for (const e of cart) {
    const list = byCampaign.get(e.campaignSlug) ?? [];
    list.push(e);
    byCampaign.set(e.campaignSlug, list);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="card divide-y divide-line p-5">
        <h2 className="pb-3 text-xl">Товары ({count} шт.)</h2>
        {cart.map((e) => (
          <div key={e.key} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <Link href={`/product/${e.itemId}`} className="flex min-w-0 flex-1 items-center gap-3">
              {e.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={e.image} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" />
              )}
              <span className="min-w-0">
                <span className="block font-medium leading-snug">{e.title}</span>
                <span className="mt-0.5 block text-xs text-muted">
                  {e.variant ? `${e.variant} · ` : ""}
                  {formatMoney(e.price)} за шт.
                  {e.weightGrams ? ` · ${formatWeight(e.weightGrams)}` : ""}
                </span>
              </span>
            </Link>
            <div className="flex items-center gap-2">
              <button type="button" aria-label="Меньше" onClick={() => setCart(updateGlobalCartQty(e.key, -1))} className="grid h-9 w-9 place-items-center rounded-full border border-line hover:border-ink">
                −
              </button>
              <span className="w-8 text-center text-sm font-bold">{e.qty}</span>
              <button type="button" aria-label="Больше" onClick={() => setCart(updateGlobalCartQty(e.key, 1))} className="grid h-9 w-9 place-items-center rounded-full border border-line hover:border-ink">
                +
              </button>
              <span className="ml-2 w-24 text-right text-sm font-bold">{formatMoney(e.price * e.qty)}</span>
              <button type="button" aria-label="Удалить" onClick={() => setCart(removeFromGlobalCart(e.key))} className="ml-1 text-sm text-muted hover:text-red-600">
                ✕
              </button>
            </div>
          </div>
        ))}
        {byCampaign.size > 1 && (
          <p className="pt-3 text-xs text-muted">
            В корзине товары из {byCampaign.size} закупок — при оформлении создадим отдельные заказы по каждой закупке.
          </p>
        )}
      </div>

      <aside className="card h-fit space-y-3 p-5 lg:sticky lg:top-24">
        <h2 className="text-lg">Итого</h2>
        <div className="space-y-1.5 text-sm">
          <div className="flex justify-between">
            <span className="text-muted">Товары ({count} шт.)</span>
            <span>{formatMoney(base)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Комиссия организатора {commissionPercent}% (уже в цене)</span>
            <span>{formatMoney(commission)}</span>
          </div>
          {weight > 0 && (
            <div className="flex justify-between">
              <span className="text-muted">Вес корзины</span>
              <span>{formatWeight(weight)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-line pt-2 text-base font-bold">
            <span>К оплате после стопа</span>
            <span>{formatMoney(total)}</span>
          </div>
        </div>
        <p className="text-xs text-muted">Деньги сейчас не списываются. Оплата в 2 этапа: товар — после стопа (реквизиты придут в личный кабинет), доставка — по счёту, в течение 7 дней.</p>
        <Link href="/checkout" className="btn btn-primary w-full">
          Оформить заказ →
        </Link>
        <Link href="/catalog" className="btn btn-outline w-full">
          Продолжить покупки
        </Link>
      </aside>
    </div>
  );
}
