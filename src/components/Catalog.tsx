import Link from "next/link";
import { getUser } from "@/lib/auth";
import { listPublicCampaigns } from "@/lib/campaigns";
import { flattenTree } from "@/lib/category-tree";
import { getCategories, getFavIds } from "@/lib/queries";
import CampaignCard from "./CampaignCard";

export type CatalogParams = { q?: string; category?: string; status?: string; sort?: string };

export default async function Catalog({
  params,
  fixedCategory,
  action,
}: {
  params: CatalogParams;
  fixedCategory?: string;
  action: string;
}) {
  const user = await getUser();
  const category = fixedCategory ?? params.category;
  const [cats, views, favs] = await Promise.all([
    getCategories(),
    listPublicCampaigns({
      q: params.q?.trim(),
      category,
      status: params.status,
      sort: params.sort,
    }),
    getFavIds(user?.id),
  ]);
  const now = new Date().toISOString();
  const flatCats = flattenTree(cats);

  return (
    <div className="mt-5 space-y-5">
      {/* П. 8: Сверху категории листаются пальцем или прокруткой мыши */}
      {!fixedCategory && flatCats.length > 0 && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0" aria-label="Категории">
          <Link
            href={params.q || params.sort ? `${action}?${new URLSearchParams({ ...(params.q ? { q: params.q } : {}), ...(params.sort ? { sort: params.sort } : {}) })}` : action}
            className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition ${
              !category ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink"
            }`}
          >
            Все категории
          </Link>
          {flatCats.map((c) => {
            const sp = new URLSearchParams();
            sp.set("category", c.slug);
            if (params.q) sp.set("q", params.q);
            if (params.sort) sp.set("sort", params.sort);
            const active = category === c.slug;
            return (
              <Link
                key={c.id}
                href={`${action}?${sp.toString()}`}
                className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition ${
                  active ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink"
                }`}
              >
                {c.depth > 0 ? `↳ ${c.name}` : c.name}
              </Link>
            );
          })}
        </div>
      )}

      {/* П. 7 и П. 8: Компактный однострочный фильтр (только название, категория и сортировка; цена от и до убрана) */}
      <form action={action} className="card flex flex-wrap items-center gap-3 p-3">
        <input
          id="q"
          name="q"
          defaultValue={params.q}
          placeholder="Поиск по названию закупки или товара..."
          className="input !min-h-10 min-w-[200px] flex-1 text-sm"
        />

        {!fixedCategory && (
          <select
            id="category"
            name="category"
            defaultValue={category ?? ""}
            aria-label="Категория"
            className="input !min-h-10 !w-auto min-w-[160px] text-sm"
          >
            <option value="">Все категории</option>
            {flatCats.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.depth > 0 ? `— ${c.name}` : c.name}
              </option>
            ))}
          </select>
        )}

        <select
          id="sort"
          name="sort"
          defaultValue={params.sort ?? "new"}
          aria-label="Сортировка"
          className="input !min-h-10 !w-auto min-w-[170px] text-sm"
        >
          <option value="new">Сначала новые</option>
          <option value="popular">Популярные</option>
          <option value="price_asc">Цена: по возрастанию</option>
          <option value="price_desc">Цена: по убыванию</option>
          <option value="ending">Скоро завершатся</option>
        </select>

        <button className="btn btn-primary !min-h-10 !px-5 text-sm">Найти</button>
      </form>

      {/* П. 8: Закупки отображаем по 3 в ряд */}
      <div>
        <p className="mb-3 text-xs text-muted">Найдено закупок: {views.length}</p>
        {views.length ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {views.map((v) => (
              <CampaignCard key={v.c.id} v={v} serverNow={now} isFav={favs.has(v.c.id)} loggedIn={!!user} />
            ))}
          </div>
        ) : (
          <div className="card p-10 text-center text-muted">Ничего не найдено. Попробуйте изменить фильтры.</div>
        )}
      </div>
    </div>
  );
}
