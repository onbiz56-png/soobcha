import type { Metadata } from "next";
import Link from "next/link";
import { listBrandsWithCounts } from "@/lib/brands";
import { plural } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Бренды", description: "Бренды и их категории: одежда, обувь, сумки, аксессуары. Выбирайте закупки по любимым брендам." };

export default async function BrandsPage() {
  const list = await listBrandsWithCounts();
  return (
    <div className="container-x pt-8">
      <h1 className="text-4xl">Бренды</h1>
      <p className="mt-2 text-muted">Выберите бренд, чтобы увидеть его категории и актуальные закупки.</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {list.map((b) => (
          <Link key={b.id} href={`/brands/${b.slug}`} className="card group flex flex-col items-center p-6 text-center hover:border-olive">
            <div className="grid h-24 w-24 place-items-center overflow-hidden rounded-2xl bg-beige">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {b.logo ? <img src={b.logo} alt={b.name} loading="lazy" className="h-full w-full object-contain p-2" /> : <span className="serif text-3xl">{b.name[0]}</span>}
            </div>
            <h2 className="mt-4 text-xl">{b.name}</h2>
            {b.description && <p className="mt-1 line-clamp-2 whitespace-pre-line text-sm text-muted">{b.description}</p>}
            <p className="mt-3 text-xs text-muted">
              {b.campaigns > 0 ? `${b.campaigns} ${plural(b.campaigns, "закупка", "закупки", "закупок")}` : "Закупок пока нет"}
            </p>
          </Link>
        ))}
      </div>
      {!list.length && <p className="mt-8 text-muted">Бренды скоро появятся.</p>}
    </div>
  );
}
