import type { Metadata } from "next";
import ShopCatalog, { type ShopCatalogParams } from "@/components/ShopCatalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Каталог товаров",
  description: "Каталог товаров совместной закупки: категории, подкатегории, фильтры по цене и бренду. Цена уже включает комиссию организатора.",
};

export default async function CatalogPage({ searchParams }: { searchParams: Promise<ShopCatalogParams> }) {
  const params = await searchParams;
  return (
    <div className="container-x pt-8">
      <h1 className="text-4xl">Каталог товаров</h1>
      <p className="mt-1 text-sm text-muted">Выберите товар — он попадёт в общую корзину. Стоп закупки — при наборе веса.</p>
      <ShopCatalog params={params} action="/catalog" />
    </div>
  );
}
