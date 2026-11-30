import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { brands } from "@/db/schema";
import { deleteBrandAction, deleteBrandCategoryAction, saveBrandAction, saveBrandCategoryAction } from "@/app/actions/brands";
import { requireAdmin } from "@/lib/auth";
import { getBrandCategories } from "@/lib/brands";
import { descendantIds, flattenTree, optionLabel, pathTo } from "@/lib/category-tree";
import ActionForm from "@/components/ActionForm";
import ImageField from "@/components/ImageField";

export const dynamic = "force-dynamic";

export default async function AdminBrandPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const [brand] = await db.select().from(brands).where(eq(brands.id, Number(id))).limit(1);
  if (!brand) notFound();
  const cats = await getBrandCategories(brand.id);
  const flat = flattenTree(cats);

  const ParentSelect = ({ selfId, value }: { selfId?: number; value?: number | null }) => {
    const banned = new Set(selfId ? descendantIds(cats, selfId) : []);
    return (
      <div>
        <label className="label">Находится в категории</label>
        <select name="parentId" defaultValue={value ?? ""} className="input">
          <option value="">— Сразу в бренде (верхний уровень) —</option>
          {flat.filter((c) => !banned.has(c.id)).map((c) => (
            <option key={c.id} value={c.id}>{optionLabel(c.name, c.depth)}</option>
          ))}
        </select>
      </div>
    );
  };

  return (
    <div className="space-y-8">
      <div>
        <Link href="/admin/brands" className="text-sm text-muted hover:text-olive">← Все бренды</Link>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl md:text-4xl">{brand.name}</h1>
          <Link href={`/brands/${brand.slug}`} className="btn btn-outline btn-sm" target="_blank">Открыть на сайте</Link>
        </div>
      </div>

      <section className="card p-5">
        <h2 className="mb-3 text-xl">Категории и подкатегории бренда</h2>
        <p className="mb-4 text-sm text-muted">Например: Одежда → Платья, Обувь → Кроссовки. Можно вкладывать до 5 уровней. Названия вносите вы.</p>

        <ActionForm action={saveBrandCategoryAction} submit="Добавить" className="grid gap-3 md:grid-cols-2" submitClass="btn btn-primary btn-sm">
          <input type="hidden" name="brandId" value={brand.id} />
          <input type="hidden" name="multi" value="1" />
          <div className="md:col-span-2">
            <label className="label">Названия (можно сразу несколько через запятую)</label>
            <input name="name" className="input" placeholder="Одежда, Обувь, Сумки, Ремни, Часы, Бижутерия, Платки" required />
          </div>
          <ParentSelect />
          <div>
            <label className="label">Порядок</label>
            <input name="sortOrder" type="number" defaultValue={(cats.length + 1) * 10} className="input !w-28" />
          </div>
        </ActionForm>

        <div className="mt-6 space-y-2">
          {flat.map((c) => (
            <details key={c.id} className="rounded-xl border border-line p-3" style={{ marginLeft: `${Math.min(c.depth, 5) * 20}px` }}>
              <summary className="flex cursor-pointer flex-wrap items-center gap-2">
                {c.depth > 0 && <span className="text-muted">↳</span>}
                <span className="font-medium">{c.name}</span>
                {c.depth > 0 && <span className="text-xs text-muted">{pathTo(cats, c.id).map((x) => x.name).join(" › ")}</span>}
              </summary>
              <div className="mt-3 space-y-3 border-t border-line pt-3">
                <ActionForm action={saveBrandCategoryAction} submit="Сохранить" className="space-y-3" submitClass="btn btn-outline btn-sm">
                  <input type="hidden" name="brandId" value={brand.id} />
                  <input type="hidden" name="id" value={c.id} />
                  <div>
                    <label className="label">Название</label>
                    <input name="name" defaultValue={c.name} className="input" required />
                  </div>
                  <ParentSelect selfId={c.id} value={c.parentId} />
                  <div>
                    <label className="label">Порядок</label>
                    <input name="sortOrder" type="number" defaultValue={c.sortOrder} className="input !w-28" />
                  </div>
                </ActionForm>
                <div className="rounded-xl bg-beige p-3">
                  <p className="mb-2 text-sm font-medium">Добавить подкатегории в «{c.name}»</p>
                  <ActionForm action={saveBrandCategoryAction} submit="Добавить" className="flex flex-wrap items-end gap-2" submitClass="btn btn-primary btn-sm">
                    <input type="hidden" name="brandId" value={brand.id} />
                    <input type="hidden" name="parentId" value={c.id} />
                    <input type="hidden" name="multi" value="1" />
                    <input name="name" className="input !w-full sm:!w-96" placeholder="Через запятую: Платья, Юбки, Брюки" aria-label="Названия подкатегорий" required />
                    <input name="sortOrder" type="number" defaultValue={10} className="input !w-24" aria-label="Порядок" />
                  </ActionForm>
                </div>
                <form action={deleteBrandCategoryAction}>
                  <input type="hidden" name="id" value={c.id} />
                  <button className="text-sm text-muted hover:text-ink">Удалить категорию</button>
                  <span className="ml-2 text-xs text-muted">Подкатегории переместятся на уровень выше.</span>
                </form>
              </div>
            </details>
          ))}
          {!flat.length && <p className="text-muted">Пока ни одной категории. Добавьте первую выше.</p>}
        </div>
      </section>

      <section className="card p-5">
        <h2 className="mb-3 text-xl">Данные бренда</h2>
        <ActionForm action={saveBrandAction} submit="Сохранить" className="space-y-3">
          <input type="hidden" name="id" value={brand.id} />
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="label">Название</label>
              <input name="name" defaultValue={brand.name} className="input" required />
            </div>
            <div>
              <label className="label">Порядок</label>
              <input name="sortOrder" type="number" defaultValue={brand.sortOrder} className="input !w-28" />
            </div>
          </div>
          <div>
            <label className="label">Описание</label>
            <textarea name="description" defaultValue={brand.description} rows={3} className="input" />
          </div>
          <ImageField name="logo" label="Логотип" defaultValue={brand.logo} />
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" name="isActive" defaultChecked={brand.isActive} className="h-4 w-4 accent-[#73765d]" />
            Показывать на сайте
          </label>
        </ActionForm>
        <form action={deleteBrandAction} className="mt-4">
          <input type="hidden" name="id" value={brand.id} />
          <button className="text-sm text-muted hover:text-ink">Удалить бренд</button>
          <span className="ml-2 text-xs text-muted">Его категории удалятся, закупки останутся без привязки к бренду.</span>
        </form>
      </section>
    </div>
  );
}
