import type { CampaignItem, CampaignSection } from "@/db/schema";
import { saveItemAction } from "@/app/actions/admin";
import ActionForm from "./ActionForm";
import ImageField from "./ImageField";

/** Форма товара каталога закупки: и создание, и редактирование */
export default function ItemForm({ campaignId, item, sections = [], nextSort = 0 }: { campaignId: number; item?: CampaignItem; sections?: CampaignSection[]; nextSort?: number }) {
  const k = item ? `i${item.id}` : "new";
  return (
    <ActionForm action={saveItemAction} submit={item ? "Сохранить товар" : "Добавить товар"} className="space-y-4">
      <input type="hidden" name="campaignId" value={campaignId} />
      {item && <input type="hidden" name="id" value={item.id} />}
      <div>
        <label className="label" htmlFor={`${k}-title`}>Название товара</label>
        <input id={`${k}-title`} name="title" defaultValue={item?.title} required className="input" />
      </div>
      <div>
        <label className="label" htmlFor={`${k}-section`}>Подкатегория</label>
        <select id={`${k}-section`} name="sectionId" defaultValue={item?.sectionId ?? ""} className="input">
          <option value="">Без подкатегории</option>
          {sections.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor={`${k}-description`}>Описание</label>
        <textarea id={`${k}-description`} name="description" defaultValue={item?.description} rows={3} className="input" />
      </div>
      <ImageField name="images" label="Фотографии товара" defaultValue={item?.images.join("\n")} multiline />
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`${k}-price`}>Цена закупки, ₽</label>
          <input id={`${k}-price`} name="price" type="number" min={1} defaultValue={item?.price} required className="input" />
        </div>
        <div>
          <label className="label" htmlFor={`${k}-retail`}>Розничная цена, ₽</label>
          <input id={`${k}-retail`} name="retailPrice" type="number" min={0} defaultValue={item?.retailPrice ?? ""} className="input" />
          <p className="hint">Только подтверждённая цена — по ней считается экономия.</p>
        </div>
        <div>
          <label className="label" htmlFor={`${k}-vlabel`}>Что выбирает покупатель</label>
          <input id={`${k}-vlabel`} name="variantLabel" defaultValue={item?.variantLabel ?? "Размер"} className="input" placeholder="Размер, цвет, комплектация" />
        </div>
        <div>
          <label className="label" htmlFor={`${k}-variants`}>Варианты</label>
          <input id={`${k}-variants`} name="variants" defaultValue={item?.variants.join(", ")} className="input" placeholder="через запятую; пусто — без вариантов" />
        </div>
        <div>
          <label className="label" htmlFor={`${k}-sort`}>Порядок в каталоге</label>
          <input id={`${k}-sort`} name="sortOrder" type="number" defaultValue={item?.sortOrder ?? nextSort} className="input" />
          <p className="hint">Чем меньше число, тем выше товар.</p>
        </div>
        <label className="flex items-center gap-3 self-end pb-3 text-sm">
          <input type="checkbox" name="isActive" defaultChecked={item?.isActive ?? true} className="h-4 w-4 accent-[#73765d]" />
          Показывать покупателям
        </label>
      </div>
    </ActionForm>
  );
}
