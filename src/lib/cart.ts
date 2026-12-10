"use client";

/** Общая корзина магазина (все закупки) */
export type GlobalCartEntry = {
  key: string; // `${itemId}::${variant}`
  itemId: number;
  campaignId: number;
  campaignSlug: string;
  title: string;
  variant: string;
  price: number;
  qty: number;
  image: string | null;
  weightGrams: number;
};

export const CART_KEY = "soobcha_cart_global";
export const CART_EVENT = "soobcha-cart-change";

function readRaw(): GlobalCartEntry[] {
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is GlobalCartEntry =>
        e && typeof e.itemId === "number" && typeof e.qty === "number" && e.qty > 0 && typeof e.campaignId === "number",
    );
  } catch {
    return [];
  }
}

/** Миграция старых корзин по закупкам (soobcha_cart_<slug>) в общую */
function migrateOldCarts(): GlobalCartEntry[] {
  const out: GlobalCartEntry[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith("soobcha_cart_") || k === CART_KEY) continue;
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) continue;
      for (const e of parsed) {
        if (!e || typeof e.itemId !== "number") continue;
        out.push({
          key: String(e.key ?? `${e.itemId}::${e.variant ?? ""}`),
          itemId: e.itemId,
          campaignId: Number(e.campaignId ?? 0),
          campaignSlug: String(e.campaignSlug ?? k.replace("soobcha_cart_", "")),
          title: String(e.title ?? ""),
          variant: String(e.variant ?? ""),
          price: Number(e.price ?? 0),
          qty: Number(e.qty ?? 0),
          image: e.image ?? null,
          weightGrams: Number(e.weightGrams ?? 0),
        });
      }
    }
  } catch {
    // игнорируем
  }
  return out.filter((e) => e.campaignId > 0 && e.qty > 0);
}

export function loadGlobalCart(): GlobalCartEntry[] {
  const cur = readRaw();
  if (cur.length) return cur;
  const migrated = migrateOldCarts();
  if (migrated.length) {
    saveGlobalCart(migrated);
    return migrated;
  }
  return [];
}

export function saveGlobalCart(next: GlobalCartEntry[]) {
  try {
    if (next.length) localStorage.setItem(CART_KEY, JSON.stringify(next));
    else localStorage.removeItem(CART_KEY);
  } catch {
    // игнорируем
  }
  window.dispatchEvent(new Event(CART_EVENT));
}

export function cartCount(cart: GlobalCartEntry[]) {
  return cart.reduce((s, c) => s + c.qty, 0);
}

export function cartTotal(cart: GlobalCartEntry[]) {
  return cart.reduce((s, c) => s + c.qty * c.price, 0);
}

export function cartWeight(cart: GlobalCartEntry[]) {
  return cart.reduce((s, c) => s + c.qty * (c.weightGrams ?? 0), 0);
}

export function addToGlobalCart(entry: Omit<GlobalCartEntry, "key"> & { key?: string }) {
  const cart = loadGlobalCart();
  const key = entry.key ?? `${entry.itemId}::${entry.variant}`;
  const idx = cart.findIndex((c) => c.key === key);
  let next: GlobalCartEntry[];
  if (idx >= 0) {
    next = cart.map((c, i) => (i === idx ? { ...c, qty: c.qty + entry.qty } : c));
  } else {
    next = [...cart, { ...entry, key }];
  }
  saveGlobalCart(next);
  return next;
}

export function updateGlobalCartQty(key: string, delta: number) {
  const next = loadGlobalCart()
    .map((c) => (c.key === key ? { ...c, qty: c.qty + delta } : c))
    .filter((c) => c.qty > 0);
  saveGlobalCart(next);
  return next;
}

export function removeFromGlobalCart(key: string) {
  const next = loadGlobalCart().filter((c) => c.key !== key);
  saveGlobalCart(next);
  return next;
}

export function clearGlobalCart() {
  saveGlobalCart([]);
}
