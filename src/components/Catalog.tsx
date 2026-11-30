import { getUser } from "@/lib/auth";
import { listPublicCampaigns } from "@/lib/campaigns";
import { flattenTree, optionLabel } from "@/lib/category-tree";
import { getCategories, getFavIds } from "@/lib/queries";
import CampaignCard from "./CampaignCard";

export type CatalogParams = { q?: string; category?: string; status?: string; min?: string; max?: string; sort?: string };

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
      min: params.min ? Number(params.min) : undefined,
      max: params.max ? Number(params.max) : undefined,
      sort: params.sort,
    }),
    getFavIds(user?.id),
  ]);
  const now = new Date().toISOString();
  return (
    <div className="mt-6 grid gap-8 lg:grid-cols-[260px_1fr]">
      <form action={action} className="card h-fit space-y-4 p-5">
        <div>
          <label className="label" htmlFor="q">Поиск</label>
          <input id="q" name="q" defaultValue={params.q} placeholder="Название, бренд, категория" className="input" />
        </div>
        {!fixedCategory && (
          <div>
            <label className="label" htmlFor="category">Категория</label>
            <select id="category" name="category" defaultValue={category ?? ""} className="input">
              <option value="">Все категории</option>
              {flattenTree(cats).map((c) => (
                <option key={c.id} value={c.slug}>{optionLabel(c.name, c.depth)}</option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label className="label" htmlFor="status">Статус</label>
          <select id="status" name="status" defaultValue={params.status ?? ""} className="input">
            <option value="">Актуальные</option>
            <option value="open">Сбор открыт</option>
            <option value="goal">Цель набрана</option>
            <option value="scheduled">Скоро старт</option>
            <option value="closed">Сбор завершён</option>
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label" htmlFor="min">Цена от</label>
            <input id="min" name="min" type="number" min={0} defaultValue={params.min} className="input" />
          </div>
          <div>
            <label className="label" htmlFor="max">до, ₽</label>
            <input id="max" name="max" type="number" min={0} defaultValue={params.max} className="input" />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="sort">Сортировка</label>
          <select id="sort" name="sort" defaultValue={params.sort ?? "new"} className="input">
            <option value="new">Сначала новые</option>
            <option value="popular">Популярные</option>
            <option value="price_asc">Цена: по возрастанию</option>
            <option value="price_desc">Цена: по убыванию</option>
            <option value="ending">Скоро завершатся</option>
          </select>
        </div>
        <button className="btn btn-primary w-full">Применить</button>
      </form>
      <div>
        <p className="mb-4 text-sm text-muted">Найдено закупок: {views.length}</p>
        {views.length ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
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
