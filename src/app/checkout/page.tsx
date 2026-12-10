import type { Metadata } from "next";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { addresses } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { getDefaultCampaignTerms } from "@/lib/catalog";
import { getShopSettings } from "@/lib/shop-settings";
import ShopCheckoutForm from "@/components/ShopCheckoutForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Оформление заказа", robots: { index: false } };

export default async function GlobalCheckoutPage() {
  const user = await requireUser("/checkout");
  const [addrs, terms, shop] = await Promise.all([
    db.select().from(addresses).where(eq(addresses.userId, user.id)),
    getDefaultCampaignTerms(),
    getShopSettings(),
  ]);
  return (
    <div className="container-x max-w-5xl pt-8">
      <Link href="/cart" className="text-sm text-muted hover:text-olive">
        ← В корзину
      </Link>
      <h1 className="mt-2 text-4xl">Оформление заказа</h1>
      <p className="mt-1 text-sm text-muted">
        Если в корзине товары из разных закупок — создадим отдельные заказы по каждой. Цена уже включает комиссию {shop.commissionPercent}%.
      </p>
      <div className="mt-6">
        <ShopCheckoutForm
          deliveryMethods={terms.deliveryMethods}
          userName={user.name}
          userPhone={user.phone}
          addresses={addrs}
          commissionPercent={shop.commissionPercent}
        />
      </div>
    </div>
  );
}
