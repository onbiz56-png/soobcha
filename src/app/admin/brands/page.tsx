import Link from "next/link";
import { saveBrandAction } from "@/app/actions/brands";
import { requireAdmin } from "@/lib/auth";
import { listBrandsWithCounts } from "@/lib/brands";
import ActionForm from "@/components/ActionForm";
import ImageField from "@/components/ImageField";

export const dynamic = "force-dynamic";

export default async function AdminBrands() {
  await requireAdmin();
  const list = await listBrandsWithCounts({ onlyActive: false });
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl md:text-4xl">Бренды</h1>
        <p className="mt-1 text-sm text-muted">
          Отдельный раздел сайта. У каждого бренда свои категории и подкатегории (одежда, обувь, сумки…), названия вносите вы. Закупки привязываются к бренду или его категории в форме закупки.
        </p>
      </div>

      <div className="card p-5">
        <h2 className="mb-3 text-xl">Новый бренд</h2>
        <ActionForm action={saveBrandAction} submit="Создать бренд" className="space-y-3">
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="label">Название бренда</label>
              <input name="name" className="input" required />
            </div>
            <div>
              <label className="label">Порядок</label>
              <input name="sortOrder" type="number" defaultValue={(list.length + 1) * 10} className="input !w-28" />
            </div>
          </div>
          <div>
            <label className="label">Описание</label>
            <textarea name="description" rows={2} className="input" placeholder="Необязательно" />
          </div>
          <ImageField name="logo" label="Логотип" />
        </ActionForm>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {list.map((b) => (
          <Link key={b.id} href={`/admin/brands/${b.id}`} className="card flex items-center gap-4 p-4 hover:border-olive">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {b.logo ? <img src={b.logo} alt="" className="h-14 w-14 rounded-lg object-contain" /> : <span className="grid h-14 w-14 place-items-center rounded-lg bg-beige text-lg">{b.name[0]}</span>}
            <div className="min-w-0 flex-1">
              <p className="font-medium">{b.name}</p>
              <p className="text-xs text-muted">Закупок: {b.campaigns}{!b.isActive && " · скрыт"}</p>
            </div>
            <span className="text-sm text-olive">Открыть →</span>
          </Link>
        ))}
        {!list.length && <p className="text-muted">Брендов пока нет. Создайте первый выше.</p>}
      </div>
    </div>
  );
}
