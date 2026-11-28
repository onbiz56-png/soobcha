import { deleteCategoryAction, saveCategoryAction } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { descendantIds, flattenTree, optionLabel, pathTo } from "@/lib/category-tree";
import { getCategories } from "@/lib/queries";
import ActionForm from "@/components/ActionForm";
import ImageField from "@/components/ImageField";

export const dynamic = "force-dynamic";

export default async function AdminCategories() {
  await requireAdmin();
  const cats = await getCategories();
  const flat = flattenTree(cats);

  /** Список «Родительская категория»: без самой категории и её потомков */
  const parentOptions = (selfId?: number) => {
    const banned = new Set(selfId ? descendantIds(cats, selfId) : []);
    return flat.filter((c) => !banned.has(c.id));
  };
  const ParentSelect = ({ selfId, value }: { selfId?: number; value?: number | null }) => (
    <div>
      <label className="label">Находится в категории</label>
      <select name="parentId" defaultValue={value ?? ""} className="input">
        <option value="">— Главная категория (верхний уровень) —</option>
        {parentOptions(selfId).map((c) => (
          <option key={c.id} value={c.id}>{optionLabel(c.name, c.depth)}</option>
        ))}
      </select>
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl md:text-4xl">Категории</h1>
        <p className="mt-1 text-sm text-muted">
          Можно строить дерево любой вложенности, например: Одежда → Спортивная одежда → Одежда для спортзала. Закупка привязывается к самой нижней подходящей категории и показывается и в родительских.
        </p>
      </div>

      <div className="card p-5">
        <h2 className="mb-3 text-xl">Новая категория или подкатегория</h2>
        <ActionForm action={saveCategoryAction} submit="Создать" className="grid gap-3 md:grid-cols-2">
          <div>
            <label className="label">Название</label>
            <input name="name" className="input" placeholder="Например, Спортивная одежда" required />
          </div>
          <ParentSelect />
          <div>
            <label className="label">Описание</label>
            <input name="description" className="input" placeholder="Необязательно" />
          </div>
          <div>
            <label className="label">Порядок</label>
            <input name="sortOrder" type="number" defaultValue={(cats.length + 1) * 10} className="input !w-28" />
          </div>
        </ActionForm>
      </div>

      <div className="space-y-3">
        {flat.map((c) => {
          const path = pathTo(cats, c.id).map((x) => x.name).join(" › ");
          return (
            <details key={c.id} className="card p-4" style={{ marginLeft: `${Math.min(c.depth, 5) * 20}px` }}>
              <summary className="flex cursor-pointer flex-wrap items-center gap-2">
                {c.depth > 0 && <span className="text-muted">↳</span>}
                <span className="font-medium">{c.name}</span>
                {c.depth > 0 && <span className="text-xs text-muted">{path}</span>}
              </summary>
              <div className="mt-4 space-y-4 border-t border-line pt-4">
                <ActionForm action={saveCategoryAction} submit="Сохранить" className="space-y-3">
                  <input type="hidden" name="id" value={c.id} />
                  <div>
                    <label className="label">Название</label>
                    <input name="name" defaultValue={c.name} className="input" required />
                  </div>
                  <ParentSelect selfId={c.id} value={c.parentId} />
                  <div>
                    <label className="label">Описание</label>
                    <input name="description" defaultValue={c.description} className="input" />
                  </div>
                  <ImageField name="image" label="Изображение" defaultValue={c.image} />
                  <div>
                    <label className="label">Порядок</label>
                    <input name="sortOrder" type="number" defaultValue={c.sortOrder} className="input !w-28" />
                  </div>
                </ActionForm>

                <div className="rounded-xl bg-beige p-3">
                  <p className="mb-2 text-sm font-medium">Добавить подкатегорию в «{c.name}»</p>
                  <ActionForm action={saveCategoryAction} submit="Добавить" className="flex flex-wrap items-end gap-2" submitClass="btn btn-primary btn-sm">
                    <input type="hidden" name="parentId" value={c.id} />
                    <input type="hidden" name="multi" value="1" />
                    <input name="name" className="input !w-full sm:!w-96" placeholder="Можно сразу несколько через запятую: Кофты, Футболки, Топы" aria-label="Названия подкатегорий" required />
                    <input name="sortOrder" type="number" defaultValue={(c.sortOrder || 0) + 10} className="input !w-24" aria-label="Порядок" />
                  </ActionForm>
                </div>

                <form action={deleteCategoryAction}>
                  <input type="hidden" name="id" value={c.id} />
                  <button className="text-sm text-muted hover:text-ink">Удалить категорию</button>
                  <span className="ml-2 text-xs text-muted">Подкатегории и закупки переместятся на уровень выше.</span>
                </form>
              </div>
            </details>
          );
        })}
        {!flat.length && <p className="text-muted">Категорий пока нет. Создайте первую выше.</p>}
      </div>
    </div>
  );
}
