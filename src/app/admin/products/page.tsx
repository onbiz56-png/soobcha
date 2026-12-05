import { deleteProductAction } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { listProducts } from "@/lib/catalog";
import { formatMoney } from "@/lib/format";
import { getCategories } from "@/lib/queries";
import ItemForm from "@/components/ItemForm";

export const dynamic = "force-dynamic";

export default async function AdminProductsPage() {
  await requireAdmin();
  const [products, categories] = await Promise.all([listProducts(), getCategories()]);
  const catMap = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl md:text-4xl">Склад товаров ({products.length})</h1>
        <p className="mt-1 text-sm text-muted">
          Создавайте товары здесь один раз, а затем добавляйте их в любые закупки в один клик.
        </p>
      </div>

      <details className="card p-5" open={!products.length}>
        <summary className="cursor-pointer text-lg font-medium text-olive">+ Создать новый товар</summary>
        <div className="mt-4 border-t border-line pt-4">
          <ItemForm standalone categories={categories} canManageGlobals />
        </div>
      </details>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((p) => (
          <details key={p.id} className="card p-4">
            <summary className="cursor-pointer list-none space-y-2">
              {p.images[0] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.images[0]} alt="" className="aspect-square w-full rounded-lg object-cover" />
              )}
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-medium leading-snug">{p.title}</h3>
                <span className="shrink-0 font-semibold">{formatMoney(p.price)}</span>
              </div>
              <div className="flex flex-wrap gap-2 text-xs text-muted">
                {p.categoryId && <span>{catMap.get(p.categoryId)}</span>}
                {p.subcategoryId && <span>› {catMap.get(p.subcategoryId)}</span>}
                <span>· Фото: {p.images.length}</span>
              </div>
              <p className="text-xs text-olive underline">Нажмите, чтобы редактировать</p>
            </summary>

            <div className="mt-4 space-y-4 border-t border-line pt-4">
              <ItemForm standalone item={p} categories={categories} canManageGlobals />
              <form action={deleteProductAction}>
                <input type="hidden" name="id" value={p.id} />
                <button className="btn btn-outline btn-sm text-[#8a3a28]">Удалить со склада</button>
              </form>
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
