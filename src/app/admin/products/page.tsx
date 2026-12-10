import Link from "next/link";
import { deleteProductAction, syncWarehouseToActiveCampaignAction } from "@/app/actions/admin";
import { db } from "@/db";
import { campaignItems, campaigns } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireAdmin } from "@/lib/auth";
import { listProducts } from "@/lib/catalog";
import { formatMoney, formatWeight } from "@/lib/format";
import { getCategories } from "@/lib/queries";
import { flattenTree, optionLabel, pathTo } from "@/lib/category-tree";
import ItemForm from "@/components/ItemForm";
import ActionForm from "@/components/ActionForm";

export const dynamic = "force-dynamic";

type Search = { q?: string; categoryId?: string; subcategoryId?: string };

export default async function AdminProductsPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdmin();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().toLowerCase();
  const catFilter = Number(sp.categoryId) || 0;
  const subFilter = Number(sp.subcategoryId) || 0;

  const [all, categories] = await Promise.all([listProducts(), getCategories()]);
  const links = await db
    .select({
      productId: campaignItems.productId,
      campaignId: campaignItems.campaignId,
      status: campaigns.status,
      archivedAt: campaigns.archivedAt,
    })
    .from(campaignItems)
    .innerJoin(campaigns, eq(campaigns.id, campaignItems.campaignId));
  const ACTIVE = ["open", "goal_reached", "scheduled"];
  const linkedIds = new Set(
    links
      .filter((l) => l.status && ACTIVE.includes(l.status) && !l.archivedAt)
      .map((l) => l.productId)
      .filter((id): id is number => id != null),
  );
  const hiddenIds = new Set(
    links
      .filter((l) => !(l.status && ACTIVE.includes(l.status) && !l.archivedAt))
      .map((l) => l.productId)
      .filter((id): id is number => id != null && !linkedIds.has(id)),
  );
  const orphanCount = all.filter((pr) => pr.isActive && !linkedIds.has(pr.id)).length;
  const flat = flattenTree(categories);
  const catById = new Map(categories.map((c) => [c.id, c]));

  // Фильтрация (поиск + категория/подкатегория с учётом дерева)
  const products = all.filter((p) => {
    if (q && !p.title.toLowerCase().includes(q)) return false;
    if (catFilter) {
      const path = pathTo(categories, p.subcategoryId ?? p.categoryId);
      const rootId = path[0]?.id ?? p.categoryId;
      const directId = p.categoryId;
      if (rootId !== catFilter && directId !== catFilter) return false;
    }
    if (subFilter && p.subcategoryId !== subFilter && p.categoryId !== subFilter) return false;
    return true;
  });

  // Группировка: корневая категория → подкатегория (прямой ребёнок) → без категории
  type Group = { rootName: string; rootId: number | null; subs: Map<string, typeof products> };
  const groups = new Map<string, Group>();
  const ensure = (key: string, rootName: string, rootId: number | null): Group => {
    let g = groups.get(key);
    if (!g) {
      g = { rootName, rootId, subs: new Map() };
      groups.set(key, g);
    }
    return g;
  };
  for (const p of products) {
    const path = pathTo(categories, p.subcategoryId ?? p.categoryId);
    const root = path[0] ?? null;
    const sub = path.length > 1 ? path[1] : p.subcategoryId ? catById.get(p.subcategoryId) : null;
    const g = ensure(root ? `r${root.id}` : "none", root?.name ?? "Без категории", root?.id ?? null);
    const subKey = sub ? `s${sub.id}` : "direct";
    const subName = sub ? sub.name : root ? "Товары категории" : "Без подкатегории";
    const list = g.subs.get(subKey) ?? [];
    list.push(p);
    g.subs.set(subKey, list);
  }
  const groupList = [...groups.values()].sort((a, b) => a.rootName.localeCompare(b.rootName, "ru"));
  const rootCats = categories.filter((c) => !c.parentId);
  const subOptions = catFilter ? categories.filter((c) => c.parentId === catFilter) : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl md:text-4xl">Товары ({products.length})</h1>
          <p className="mt-1 text-sm text-muted">
            Склад товаров, разобранных по категориям. Создавайте товар один раз — затем добавляйте в закупку в один клик.
          </p>
        </div>
        <div className="flex gap-2 text-xs">
          <span className="badge">Всего на складе: {all.length}</span>
          <span className="badge">Категорий: {categories.length}</span>
        </div>
      </div>

      <details className="card p-5" open={!all.length}>
        <summary className="cursor-pointer text-lg font-medium text-olive">+ Создать новый товар</summary>
        <div className="mt-4 border-t border-line pt-4">
          <ItemForm standalone categories={categories} canManageGlobals />
        </div>
      </details>

      {orphanCount > 0 && (
        <div className="card border-amber-200 bg-amber-50 p-4">
          <p className="text-sm">
            <b>Не в каталоге: {orphanCount}</b> — товар(ы) есть на складе, но не добавлены в активную закупку, поэтому не видны покупателям.
          </p>
          <ActionForm action={async () => syncWarehouseToActiveCampaignAction()} submit="Показать все в каталоге" submitClass="btn btn-primary btn-sm mt-3"><span className="hidden" /></ActionForm>
        </div>
      )}

      {/* Поиск и фильтры */}
      <form method="get" className="card flex flex-wrap items-end gap-3 p-4">
        <label className="min-w-[200px] flex-1">
          <span className="mb-1 block text-xs font-medium text-muted">Поиск по названию</span>
          <input name="q" defaultValue={sp.q ?? ""} className="input" placeholder="Например: кроссовки" />
        </label>
        <label>
          <span className="mb-1 block text-xs font-medium text-muted">Категория</span>
          <select name="categoryId" defaultValue={String(catFilter || "")} className="input min-w-[180px]">
            <option value="">Все категории</option>
            {rootCats.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="mb-1 block text-xs font-medium text-muted">Подкатегория</span>
          <select name="subcategoryId" defaultValue={String(subFilter || "")} className="input min-w-[180px]">
            <option value="">Все подкатегории</option>
            {subOptions.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>
        <button className="btn btn-primary btn-sm">Найти</button>
        {(q || catFilter || subFilter) && (
          <Link href="/admin/products" className="btn btn-outline btn-sm">Сбросить</Link>
        )}
      </form>

      {/* Быстрая навигация по категориям */}
      {groupList.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {groupList.map((g) => (
            <a key={g.rootName} href={`#cat-${g.rootId ?? "none"}`} className="rounded-full border border-line bg-white px-3 py-1.5 text-xs font-medium hover:border-ink">
              {g.rootName} ({[...g.subs.values()].reduce((n, l) => n + l.length, 0)})
            </a>
          ))}
        </div>
      )}

      {!products.length && (
        <p className="card p-8 text-center text-muted">Ничего не найдено. Попробуйте другой запрос или создайте товар выше.</p>
      )}

      {groupList.map((g) => {
        const total = [...g.subs.values()].reduce((n, l) => n + l.length, 0);
        return (
          <section key={g.rootName} id={`cat-${g.rootId ?? "none"}`} className="scroll-mt-24">
            <div className="mb-3 flex items-baseline gap-3">
              <h2 className="text-2xl">{g.rootName}</h2>
              <span className="text-sm text-muted">{total} товар{total === 1 ? "" : total < 5 ? "а" : "ов"}</span>
            </div>
            <div className="space-y-5">
              {[...g.subs.entries()].map(([subKey, list]) => {
                const subName = list[0] ? (pathTo(categories, list[0].subcategoryId ?? list[0].categoryId)[1]?.name ?? (list[0].subcategoryId ? catById.get(list[0].subcategoryId)?.name : null) ?? "Товары категории") : "Товары";
                return (
                  <div key={subKey}>
                    <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{subName} · {list.length}</h3>
                    <div className="card divide-y divide-line overflow-hidden">
                      {list.map((p) => {
                        const path = pathTo(categories, p.subcategoryId ?? p.categoryId);
                        const crumb = path.map((c) => c.name).join(" › ") || "Без категории";
                        const cover = p.images?.[0];
                        const variantsCount = p.variantConfigs?.length ?? p.variants?.length ?? 0;
                        return (
                          <details key={p.id} className="group">
                            <summary className="flex cursor-pointer list-none items-center gap-3 p-3 transition hover:bg-beige/40">
                              {cover ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={cover} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
                              ) : (
                                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-beige text-lg text-muted">▢</span>
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-medium leading-snug">{p.title}</p>
                                <p className="truncate text-xs text-muted">{crumb} · фото: {p.images?.length ?? 0}{variantsCount ? ` · вариантов: ${variantsCount}` : ""}{p.weightGrams ? ` · вес: ${formatWeight(p.weightGrams)}` : " · вес не указан"}</p>
                                <p className="mt-0.5">
                                  {linkedIds.has(p.id) ? (
                                    <span className="badge badge-olive text-[10px]">В каталоге</span>
                                  ) : hiddenIds.has(p.id) ? (
                                    <span className="badge text-[10px] !border-amber-300 !bg-amber-50 !text-amber-800">Закупка не открыта — не виден</span>
                                  ) : (
                                    <span className="badge text-[10px] !border-amber-300 !bg-amber-50 !text-amber-800">Не в каталоге</span>
                                  )}
                                  {!p.isActive && <span className="badge ml-1 text-[10px]">Скрыт</span>}
                                </p>
                              </div>
                              <div className="shrink-0 text-right">
                                <p className="font-semibold">{formatMoney(p.price)}</p>
                                {p.retailPrice && p.retailPrice > p.price && (
                                  <p className="text-xs text-muted line-through">{formatMoney(p.retailPrice)}</p>
                                )}
                              </div>
                              <span className="hidden shrink-0 text-xs text-olive underline sm:block">Редактировать</span>
                              <span className="shrink-0 text-muted transition group-open:rotate-180">▾</span>
                            </summary>
                            <div className="space-y-4 border-t border-line bg-white p-4">
                              <ItemForm standalone item={p} categories={categories} canManageGlobals />
                              <form action={deleteProductAction}>
                                <input type="hidden" name="id" value={p.id} />
                                <button className="btn btn-outline btn-sm text-[#8a3a28]">Удалить со склада</button>
                              </form>
                            </div>
                          </details>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      <p className="text-xs text-muted">
        Подсказка: список отсортирован по категориям дерева. Чтобы товар попал в нужную группу — укажите категорию и подкатегорию в форме редактирования.
      </p>
    </div>
  );
}
