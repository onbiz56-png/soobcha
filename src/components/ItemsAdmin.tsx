import type { CampaignItem, CampaignSection } from "@/db/schema";
import { deleteItemAction, deleteSectionAction, saveSectionAction } from "@/app/actions/admin";
import { groupBySection } from "@/lib/catalog";
import { formatMoney } from "@/lib/format";
import ActionForm from "./ActionForm";
import ItemForm from "./ItemForm";

/** Управление каталогом закупки в админке: подкатегории и товары */
export default function ItemsAdmin({ campaignId, items, sections }: { campaignId: number; items: CampaignItem[]; sections: CampaignSection[] }) {
  const nextSort = items.reduce((m, i) => Math.max(m, i.sortOrder), 0) + 10;
  const nextSectionSort = sections.reduce((m, s) => Math.max(m, s.sortOrder), 0) + 10;
  const groups = groupBySection(sections, items);
  return (
    <section className="space-y-6">
      <h2 className="text-2xl">Каталог закупки ({items.length})</h2>

      <div className="card space-y-3 p-4">
        <h3 className="text-lg">Подкатегории</h3>
        <p className="text-xs text-muted">Разделы каталога именно этой закупки, например «Размеры 24–30» или «Аксессуары». Покупатель увидит товары сгруппированными.</p>
        {sections.map((s) => (
          <div key={s.id} className="flex flex-wrap items-start gap-2 border-t border-line pt-3">
            <ActionForm action={saveSectionAction} submit="Сохранить" className="flex flex-1 flex-wrap items-end gap-2" submitClass="btn btn-outline btn-sm">
              <input type="hidden" name="campaignId" value={campaignId} />
              <input type="hidden" name="id" value={s.id} />
              <input name="name" defaultValue={s.name} required aria-label="Название подкатегории" className="input !w-56" />
              <input name="sortOrder" type="number" defaultValue={s.sortOrder} aria-label="Порядок" className="input !w-24" />
            </ActionForm>
            <form action={deleteSectionAction}>
              <input type="hidden" name="campaignId" value={campaignId} />
              <input type="hidden" name="id" value={s.id} />
              <button className="btn btn-outline btn-sm">Удалить</button>
            </form>
          </div>
        ))}
        <ActionForm action={saveSectionAction} submit="Добавить подкатегорию" className="flex flex-wrap items-end gap-2 border-t border-line pt-3" submitClass="btn btn-primary btn-sm">
          <input type="hidden" name="campaignId" value={campaignId} />
          <input name="name" required placeholder="Название подкатегории" aria-label="Новая подкатегория" className="input !w-56" />
          <input name="sortOrder" type="number" defaultValue={nextSectionSort} aria-label="Порядок" className="input !w-24" />
        </ActionForm>
      </div>

      {!items.length && (
        <p className="rounded-xl bg-beige px-4 py-3 text-sm">В каталоге пока нет товаров. Добавьте хотя бы один — без этого закупку нельзя опубликовать.</p>
      )}
      {groups.map((g) => (
        <div key={g.section?.id ?? "none"} className="space-y-3">
          {(sections.length > 0) && <h3 className="text-lg">{g.section?.name ?? "Без подкатегории"}</h3>}
          {g.items.map((it) => (
            <details key={it.id} className="card p-4">
              <summary className="flex cursor-pointer flex-wrap items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {it.images[0] && <img src={it.images[0]} alt="" className="h-12 w-12 rounded-lg object-cover" />}
                <span className="min-w-0 flex-1 font-medium">{it.title}</span>
                {!it.isActive && <span className="badge">Скрыт</span>}
                {it.variants.length > 0 && <span className="text-xs text-muted">{it.variantLabel}: {it.variants.join(", ")}</span>}
                <span className="text-sm font-semibold">{formatMoney(it.price)}</span>
              </summary>
              <div className="mt-4 space-y-4 border-t border-line pt-4">
                <ItemForm campaignId={campaignId} item={it} sections={sections} />
                <form action={deleteItemAction}>
                  <input type="hidden" name="campaignId" value={campaignId} />
                  <input type="hidden" name="id" value={it.id} />
                  <button className="btn btn-outline btn-sm">Удалить товар</button>
                  <span className="ml-3 text-xs text-muted">В уже оформленных заказах название и цена сохранятся.</span>
                </form>
              </div>
            </details>
          ))}
        </div>
      ))}
      <details className="card p-4" open={!items.length}>
        <summary className="cursor-pointer font-medium text-olive">+ Добавить товар</summary>
        <div className="mt-4 border-t border-line pt-4">
          <ItemForm campaignId={campaignId} sections={sections} nextSort={nextSort} />
        </div>
      </details>
    </section>
  );
}
