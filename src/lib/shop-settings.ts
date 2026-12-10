import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { DEFAULT_SHOP_SETTINGS, SHOP_SETTINGS_KEY, type ShopSettings } from "./constants";

export type { ShopSettings };

function sanitize(v: unknown): ShopSettings {
  const d = DEFAULT_SHOP_SETTINGS;
  if (!v || typeof v !== "object") return d;
  const o = v as Partial<ShopSettings>;
  const commissionPercent = Number(o.commissionPercent);
  const minWeightKg = Number(o.minWeightKg);
  const deliveryDays = Number(o.deliveryDays);
  return {
    commissionPercent: Number.isFinite(commissionPercent) && commissionPercent >= 0 && commissionPercent <= 50 ? commissionPercent : d.commissionPercent,
    minWeightKg: Number.isFinite(minWeightKg) && minWeightKg > 0 && minWeightKg <= 1000 ? minWeightKg : d.minWeightKg,
    deliveryDays: Number.isFinite(deliveryDays) && deliveryDays >= 0 && deliveryDays <= 365 ? Math.round(deliveryDays) : d.deliveryDays,
  };
}

export async function getShopSettings(): Promise<ShopSettings> {
  const [row] = await db.select().from(settings).where(eq(settings.key, SHOP_SETTINGS_KEY)).limit(1);
  if (!row) return DEFAULT_SHOP_SETTINGS;
  return sanitize(row.value);
}

export async function saveShopSettings(s: ShopSettings) {
  const clean = sanitize(s);
  await db
    .insert(settings)
    .values({ key: SHOP_SETTINGS_KEY, value: clean, updatedAt: new Date() })
    .onConflictDoUpdate({ target: settings.key, set: { value: clean, updatedAt: new Date() } });
  return clean;
}

/** Комиссия уже в цене: базовая цена = цена / (1 + %), комиссия = цена - базовая */
export function commissionBreakdown(price: number, commissionPercent: number) {
  const pct = Math.max(0, Math.min(50, commissionPercent));
  const base = pct > 0 ? Math.round(price / (1 + pct / 100)) : price;
  return { base, commission: price - base, percent: pct };
}
