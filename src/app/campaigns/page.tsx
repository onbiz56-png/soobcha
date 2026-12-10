import type { Metadata } from "next";
import Catalog, { type CatalogParams } from "@/components/Catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Закупки",
  description: "Активные совместные закупки: стоп при наборе веса, ориентировочная доставка до организатора.",
};

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<CatalogParams> }) {
  const params = await searchParams;
  return (
    <div className="container-x pt-8">
      <h1 className="text-4xl">Закупки</h1>
      <p className="mt-1 text-sm text-muted">Стоп — при наборе веса. Доставка до организатора — через 35 дней после стопа.</p>
      <Catalog params={params} action="/campaigns" />
    </div>
  );
}
