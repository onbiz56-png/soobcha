import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { addresses } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { getCampaignBySlug } from "@/lib/campaigns";
import { getCampaignItems, getCampaignSections } from "@/lib/catalog";
import { priceFrom } from "@/lib/format";
import { getShopSettings } from "@/lib/shop-settings";
import CheckoutForm from "@/components/CheckoutForm";
import ProgressBar from "@/components/ProgressBar";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Оформление участия", robots: { index: false } };

export default async function CheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ item?: string }>;
}) {
  const { slug } = await params;
  const { item } = await searchParams;
  const user = await requireUser(`/checkout/${slug}`);
  const v = await getCampaignBySlug(slug);
  if (!v || v.c.status === "draft") notFound();
  const { c } = v;
  const [addrs, items, sections, shop] = await Promise.all([db.select().from(addresses).where(eq(addresses.userId, user.id)), getCampaignItems(c.id), getCampaignSections(c.id), getShopSettings()]);

  return (
    <div className="container-x max-w-5xl pt-8">
      <Link href={`/campaigns/${c.slug}`} className="text-sm text-muted hover:text-olive">← К закупке</Link>
      <h1 className="mt-2 text-4xl">Оформление участия</h1>
      {!v.canJoin || !items.length ? (
        <div className="card mt-6 p-8">
          <p className="text-lg">Сбор по этой закупке завершён или ещё не начался.</p>
          <Link href="/campaigns" className="btn btn-primary mt-4">Открытые закупки</Link>
        </div>
      ) : (
        <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_340px]">
          <CheckoutForm
            campaignId={c.id}
            slug={c.slug}
            items={items.map((i) => ({
              id: i.id,
              sectionId: i.sectionId,
              title: i.title,
              description: i.description,
              image: i.images[0] ?? c.images[0] ?? null,
              price: i.price,
              retailPrice: i.retailPrice,
              variantLabel: i.variantLabel,
              variants: i.variants,
            }))}
            sections={sections.map((x) => ({ id: x.id, name: x.name }))}
            focusItemId={Number(item) || undefined}
            deliveryMethods={c.deliveryMethods}
            userName={user.name}
            userPhone={user.phone}
            addresses={addrs}
          />
          <aside className="card h-fit space-y-3 p-5 lg:sticky lg:top-24">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {c.images[0] && <img src={c.images[0]} alt="" className="aspect-[4/3] w-full rounded-xl object-cover" />}
            <h2 className="text-lg leading-snug">{c.title}</h2>
            {v.items.count > 0 && <p className="text-lg font-semibold">{priceFrom(v.items.min, v.items.max)}</p>}
            <ProgressBar percent={v.percent} reached={v.goalReached} />
            <p className="text-sm">{v.progressText}</p>
            <p className="text-xs text-muted">{v.remainingText}</p>
            <p className="text-xs text-muted">Цена уже включает комиссию организатора {shop.commissionPercent}%.</p>
          </aside>
        </div>
      )}
    </div>
  );
}
