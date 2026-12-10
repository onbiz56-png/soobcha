import Link from "next/link";
import { children, flattenTree, pathTo } from "@/lib/category-tree";
import { listShopBrands, listShopProducts, type ShopFilters } from "@/lib/shop-catalog";
import { getCategories } from "@/lib/queries";
import ShopProductCard from "./ShopProductCard";

export type ShopCatalogParams = {
  q?: string;
  category?: string;
  priceMin?: string;
  priceMax?: string;
  brand?: string;
  hasDiscount?: string;
  sort?: string;
};

export default async function ShopCatalog({ params, action = "/catalog" }: { params: ShopCatalogParams; action?: string }) {
  const [cats, brands, products] = await Promise.all([
    getCategories(),
    listShopBrands(),
    listShopProducts(params as ShopFilters),
  ]);
  const flat = flattenTree(cats);
  const rootCats = flat.filter((c) => c.depth === 0);
  const activeCat = params.category ? cats.find((c) => c.slug === params.category) : undefined;
  const activePath = activeCat ? pathTo(cats, activeCat.id) : [];
  const activeRoot = activePath[0];

  let subCats: typeof cats = [];
  let subParent = activeCat;
  if (activeCat) {
    const direct = children(cats, activeCat.id);
    if (direct.length > 0) {
      subCats = direct;
      subParent = activeCat;
    } else if (activeCat.parentId != null) {
      subCats = children(cats, activeCat.parentId);
      subParent = cats.find((c) => c.id === activeCat.parentId);
    }
  }

  const buildHref = (patch: Partial<ShopCatalogParams>) => {
    const sp = new URLSearchParams();
    const merged = { ...params, ...patch };
    if (merged.q) sp.set("q", merged.q);
    if (merged.category) sp.set("category", merged.category);
    if (merged.priceMin) sp.set("priceMin", merged.priceMin);
    if (merged.priceMax) sp.set("priceMax", merged.priceMax);
    if (merged.brand) sp.set("brand", merged.brand);
    if (merged.hasDiscount) sp.set("hasDiscount", merged.hasDiscount);
    if (merged.sort) sp.set("sort", merged.sort);
    const qs = sp.toString();
    return qs ? `${action}?${qs}` : action;
  };

  return (
    <div className="mt-5">
      {/* Категории — как на Ozon: корневые чипы + подкатегории */}
      {rootCats.length > 0 && (
        <div className="space-y-2">
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0" aria-label="Категории">
            <Link
              href={buildHref({ category: undefined })}
              className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium ${!params.category ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink"}`}
            >
              Все товары
            </Link>
            {rootCats.map((c) => (
              <Link
                key={c.id}
                href={buildHref({ category: c.slug })}
                className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium ${activeRoot?.id === c.id ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink"}`}
              >
                {c.name}
              </Link>
            ))}
          </div>
          {subCats.length > 0 && subParent && (
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0" aria-label="Подкатегории">
              <Link
                href={buildHref({ category: subParent.slug })}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium ${params.category === subParent.slug ? "border-ink bg-ink/90 text-white" : "border-line bg-stone-50 text-muted hover:border-ink"}`}
              >
                Все: {subParent.name}
              </Link>
              {subCats.map((sub) => (
                <Link
                  key={sub.id}
                  href={buildHref({ category: sub.slug })}
                  className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium ${params.category === sub.slug || activePath.some((p) => p.id === sub.id) ? "border-ink bg-ink/90 text-white" : "border-line bg-stone-50 hover:border-ink"}`}
                >
                  {sub.name}
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="mt-4 grid gap-6 lg:grid-cols-[240px_1fr]">
        {/* Фильтры слева — как на Ozon */}
        <aside className="card h-fit space-y-5 p-4 lg:sticky lg:top-24">
          <form action={action} className="space-y-5">
            <div>
              <label className="label" htmlFor="q">Поиск</label>
              <input id="q" name="q" defaultValue={params.q} placeholder="Название товара…" className="input !min-h-10 text-sm" />
            </div>
            {params.category && <input type="hidden" name="category" value={params.category} />}

            <div>
              <span className="label">Категории</span>
              <ul className="space-y-1 text-sm">
                <li>
                  <Link href={buildHref({ category: undefined })} className={!params.category ? "font-semibold text-olive" : "hover:text-olive"}>
                    Все категории
                  </Link>
                </li>
                {flat.map((c) => (
                  <li key={c.id} style={{ paddingLeft: `${c.depth * 14}px` }}>
                    <Link
                      href={buildHref({ category: c.slug })}
                      className={params.category === c.slug ? "font-semibold text-olive" : "text-muted hover:text-olive"}
                    >
                      {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <span className="label">Цена, ₽</span>
              <div className="flex items-center gap-2">
                <input name="priceMin" type="number" min={0} defaultValue={params.priceMin} placeholder="от" className="input !min-h-10 text-sm" />
                <span className="text-muted">—</span>
                <input name="priceMax" type="number" min={0} defaultValue={params.priceMax} placeholder="до" className="input !min-h-10 text-sm" />
              </div>
            </div>

            {brands.length > 0 && (
              <div>
                <label className="label" htmlFor="brand">Бренд</label>
                <select id="brand" name="brand" defaultValue={params.brand ?? ""} className="input !min-h-10 text-sm">
                  <option value="">Все бренды</option>
                  {brands.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="hasDiscount" value="1" defaultChecked={params.hasDiscount === "1"} className="h-4 w-4 accent-[#73765d]" />
              Только со скидкой
            </label>

            <div>
              <label className="label" htmlFor="sort">Сортировка</label>
              <select id="sort" name="sort" defaultValue={params.sort ?? "popular"} className="input !min-h-10 text-sm">
                <option value="popular">Сначала популярные</option>
                <option value="new">Сначала новые</option>
                <option value="price_asc">Цена: по возрастанию</option>
                <option value="price_desc">Цена: по убыванию</option>
                <option value="discount">По размеру скидки</option>
              </select>
            </div>

            <button className="btn btn-primary !min-h-10 w-full text-sm">Показать</button>
            {(params.q || params.category || params.priceMin || params.priceMax || params.brand || params.hasDiscount) && (
              <Link href={action} className="block text-center text-sm text-muted hover:text-olive">
                Сбросить фильтры
              </Link>
            )}
          </form>
        </aside>

        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted">Найдено товаров: {products.length}</p>
            <Link href="/campaigns" className="text-sm font-medium text-olive hover:underline">
              Закупки и сроки стопа →
            </Link>
          </div>
          {products.length ? (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
              {products.map((p) => (
                <ShopProductCard key={p.id} p={p} />
              ))}
            </div>
          ) : (
            <div className="card p-10 text-center text-muted">Ничего не найдено. Попробуйте изменить фильтры.</div>
          )}
        </div>
      </div>
    </div>
  );
}
