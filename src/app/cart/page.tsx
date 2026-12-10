import type { Metadata } from "next";
import GlobalCartView from "@/components/GlobalCartView";
import { getShopSettings } from "@/lib/shop-settings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Корзина", robots: { index: false } };

export default async function CartPage() {
  const shop = await getShopSettings();
  return (
    <div className="container-x pt-8">
      <h1 className="text-4xl">Корзина</h1>
      <p className="mt-1 text-sm text-muted">Общая корзина на весь магазин. Цена уже включает комиссию организатора {shop.commissionPercent}%.</p>
      <div className="mt-6">
        <GlobalCartView commissionPercent={shop.commissionPercent} />
      </div>
    </div>
  );
}
