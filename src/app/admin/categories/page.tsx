import { deleteCategoryAction, saveCategoryAction } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { getCategories } from "@/lib/queries";
import ActionForm from "@/components/ActionForm";
import ImageField from "@/components/ImageField";

export const dynamic = "force-dynamic";

export default async function AdminCategories() {
  await requireAdmin();
  const cats = await getCategories();
  return (
    <div className="space-y-6">
      <h1 className="text-3xl md:text-4xl">Категории</h1>
      <div className="grid gap-6 lg:grid-cols-2">
        {cats.map((c) => (
          <div key={c.id} className="card p-5">
            <ActionForm action={saveCategoryAction} submit="Сохранить" className="space-y-3">
              <input type="hidden" name="id" value={c.id} />
              <input name="name" defaultValue={c.name} className="input" aria-label="Название" />
              <input name="description" defaultValue={c.description} className="input" placeholder="Описание" />
              <ImageField name="image" label="Изображение" defaultValue={c.image} />
              <input name="sortOrder" type="number" defaultValue={c.sortOrder} className="input !w-28" aria-label="Порядок" />
            </ActionForm>
            <form action={deleteCategoryAction} className="mt-3">
              <input type="hidden" name="id" value={c.id} />
              <button className="text-sm text-muted hover:text-ink">Удалить категорию</button>
            </form>
          </div>
        ))}
        <div className="card p-5">
          <h2 className="mb-3 text-xl">Новая категория</h2>
          <ActionForm action={saveCategoryAction} submit="Создать" className="space-y-3">
            <input name="name" className="input" placeholder="Название" required />
            <input name="description" className="input" placeholder="Описание" />
            <ImageField name="image" label="Изображение" />
            <input name="sortOrder" type="number" defaultValue={cats.length + 1} className="input !w-28" aria-label="Порядок" />
          </ActionForm>
        </div>
      </div>
    </div>
  );
}
