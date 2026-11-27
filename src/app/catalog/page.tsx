import type { Metadata } from "next";
import Catalog, { type CatalogParams } from "@/components/Catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Каталог закупок",
  description: "Все открытые совместные закупки: постельное бельё, посуда, конструкторы, детская обувь, товары для рукоделия.",
};

export default async function CatalogPage({ searchParams }: { searchParams: Promise<CatalogParams> }) {
  const params = await searchParams;
  return (
    <div className="container-x pt-8">
      <h1 className="text-4xl">Каталог закупок</h1>
      <Catalog params={params} action="/catalog" />
    </div>
  );
}
