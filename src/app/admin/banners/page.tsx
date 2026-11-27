import { asc } from "drizzle-orm";
import { db } from "@/db";
import { banners, type Banner } from "@/db/schema";
import { deleteBannerAction, saveBannerAction } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/auth";
import ActionForm from "@/components/ActionForm";
import ImageField from "@/components/ImageField";

export const dynamic = "force-dynamic";

function BannerForm({ b }: { b?: Banner }) {
  return (
    <ActionForm action={saveBannerAction} submit={b ? "Сохранить" : "Создать баннер"} className="space-y-4">
      {b && <input type="hidden" name="id" value={b.id} />}
      <div>
        <label className="label">Заголовок</label>
        <input name="title" defaultValue={b?.title} required className="input" />
      </div>
      <div>
        <label className="label">Подзаголовок</label>
        <input name="subtitle" defaultValue={b?.subtitle} className="input" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label">Текст кнопки</label>
          <input name="buttonText" defaultValue={b?.buttonText ?? "Смотреть закупки"} className="input" />
        </div>
        <div>
          <label className="label">Ссылка кнопки</label>
          <input name="linkUrl" defaultValue={b?.linkUrl ?? "/catalog"} className="input" placeholder="/campaigns/slug или /category/slug" />
          <p className="hint">Закупка, категория или акция</p>
        </div>
      </div>
      <ImageField name="imageDesktop" label="Изображение для компьютера (широкое, ≈ 2400×960)" defaultValue={b?.imageDesktop} />
      <ImageField name="imageMobile" label="Изображение для телефона (вертикальное, ≈ 900×1100)" defaultValue={b?.imageMobile} />
      <div className="flex flex-wrap items-center gap-6">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="isActive" defaultChecked={b?.isActive ?? true} className="h-4 w-4 accent-[#73765d]" /> Показывать на главной
        </label>
        <label className="flex items-center gap-2 text-sm">
          Порядок <input name="sortOrder" type="number" defaultValue={b?.sortOrder ?? 0} className="input !w-24" />
        </label>
      </div>
      <p className="hint">Текст размещается поверх изображения — загружайте картинку без надписей. На главной показывается первый активный баннер.</p>
    </ActionForm>
  );
}

export default async function AdminBanners() {
  await requireAdmin();
  const list = await db.select().from(banners).orderBy(asc(banners.sortOrder), asc(banners.id));
  return (
    <div className="space-y-6">
      <h1 className="text-3xl md:text-4xl">Баннеры главной страницы</h1>
      <div className="grid gap-6 lg:grid-cols-2">
        {list.map((b) => (
          <div key={b.id} className="card p-5">
            <BannerForm b={b} />
            <form action={deleteBannerAction} className="mt-3">
              <input type="hidden" name="id" value={b.id} />
              <button className="text-sm text-muted hover:text-ink">Удалить баннер</button>
            </form>
          </div>
        ))}
        <div className="card p-5">
          <h2 className="mb-3 text-xl">Новый баннер</h2>
          <BannerForm />
        </div>
      </div>
    </div>
  );
}
