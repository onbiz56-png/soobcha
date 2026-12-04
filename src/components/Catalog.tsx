import Link from "next/link";
import { getUser } from "@/lib/auth";
import { listPublicCampaigns } from "@/lib/campaigns";
import { children, flattenTree, pathTo } from "@/lib/category-tree";
import { getCategories, getFavIds } from "@/lib/queries";
import CampaignCard from "./CampaignCard";

export type CatalogParams = { q?: string; category?: string; status?: string; sort?: string };

const list1ColStyle = {
  display: "flex",
  flexDirection: "column" as const,
  gap: "0.75rem",
};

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

  // Корневые категории для первой линии
  const rootCats = flatCats.filter((c) => c.depth === 0);

  // Определяем текущую выбранную категорию и путь от корня до неё
  const activeCat = category ? cats.find((c) => c.slug === category) : undefined;
  const activePath = activeCat ? pathTo(cats, activeCat.id) : [];
  const activeRoot = activePath[0];

  // Подкатегории для второй линии: если у выбранной категории есть дети — показываем их,
  // иначе если выбран самый глубокий уровень — показываем соседей (детей её родителя)
  let subCats: typeof cats = [];
  let subParent = activeCat;
  if (activeCat) {
    const directChildren = children(cats, activeCat.id);
    if (directChildren.length > 0) {
      subCats = directChildren;
      subParent = activeCat;
    } else if (activeCat.parentId != null) {
      subCats = children(cats, activeCat.parentId);
      subParent = cats.find((c) => c.id === activeCat.parentId);
    }
  }

  const buildHref = (catSlug?: string) => {
    const sp = new URLSearchParams();
    if (catSlug) sp.set("category", catSlug);
    if (params.q) sp.set("q", params.q);
    if (params.sort) sp.set("sort", params.sort);
    const qs = sp.toString();
    return qs ? `${action}?${qs}` : action;
  };

  return (
    <div className="mt-5 space-y-5">
      {!fixedCategory && rootCats.length > 0 && (
        <div className="space-y-2">
          {/* Первая линия: корневые категории */}
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0" aria-label="Категории">
            <Link
              href={buildHref()}
              className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition ${
                !category ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink"
              }`}
            >
              Все категории
            </Link>
            {rootCats.map((c) => {
              const isRootActive = activeRoot?.id === c.id;
              return (
                <Link
                  key={c.id}
                  href={buildHref(c.slug)}
                  className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition ${
                    isRootActive ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink"
                  }`}
                >
                  {c.name}
                </Link>
              );
            })}
          </div>

          {/* Вторая линия: подкатегории выбранной категории */}
          {subCats.length > 0 && subParent && (
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0" aria-label="Подкатегории">
              <Link
                href={buildHref(subParent.slug)}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                  category === subParent.slug
                    ? "border-ink bg-ink/90 text-white"
                    : "border-line bg-stone-50 text-muted hover:border-ink hover:text-ink"
                }`}
              >
                Все: {subParent.name}
              </Link>
              {subCats.map((sub) => {
                const isSubActive = category === sub.slug || activePath.some((p) => p.id === sub.id);
                return (
                  <Link
                    key={sub.id}
                    href={buildHref(sub.slug)}
                    className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                      isSubActive
                        ? "border-ink bg-ink/90 text-white"
                        : "border-line bg-stone-50 hover:border-ink"
                    }`}
                  >
                    {sub.name}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}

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

      <div>
        <p className="mb-3 text-xs text-muted">Найдено закупок: {views.length}</p>
        {views.length ? (
          <div style={list1ColStyle}>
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
