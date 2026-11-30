import type { Campaign, Category } from "@/db/schema";
import { flattenTree, optionLabel } from "@/lib/category-tree";
import { saveCampaignAction } from "@/app/actions/admin";
import { DELIVERY_METHODS, GOAL_TYPES } from "@/lib/constants";
import ActionForm from "./ActionForm";
import ImageField from "./ImageField";

export const toMskInput = (d: Date) => new Date(d.getTime() + 3 * 3600000).toISOString().slice(0, 16);

export default function CampaignForm({
  campaign,
  categories,
  organizers,
  isAdmin,
  brandOptions = [],
}: {
  campaign?: Campaign;
  categories: Category[];
  brandOptions?: { brand: { id: number; name: string }; cats: { id: number; name: string; depth: number }[] }[];
  organizers: { id: number; name: string }[];
  isAdmin: boolean;
}) {
  const c = campaign;
  const isDraft = !c || c.status === "draft";
  return (
    <ActionForm action={saveCampaignAction} submit="Сохранить" hideSubmit className="space-y-6">
      {c && <input type="hidden" name="id" value={c.id} />}
      <fieldset className="card space-y-4 p-5">
        <legend className="serif px-2 text-xl">Основное</legend>
        <div>
          <label className="label" htmlFor="title">Название</label>
          <input id="title" name="title" defaultValue={c?.title} required className="input" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="brand">Бренд</label>
            <input id="brand" name="brand" defaultValue={c?.brand} className="input" />
          </div>
          <div>
            <label className="label" htmlFor="categoryId">Категория</label>
            <select id="categoryId" name="categoryId" defaultValue={c?.categoryId ?? ""} className="input">
              <option value="">Без категории</option>
              {flattenTree(categories).map((k) => (
                <option key={k.id} value={k.id}>{optionLabel(k.name, k.depth)}</option>
              ))}
            </select>
          </div>
        </div>
        {brandOptions.length > 0 && (
          <div>
            <label className="label" htmlFor="brandRef">Раздел «Бренды»</label>
            <select id="brandRef" name="brandRef" defaultValue={c?.brandCategoryId ? `c:${c.brandCategoryId}` : c?.brandId ? `b:${c.brandId}` : ""} className="input">
              <option value="">Не привязывать к бренду</option>
              {brandOptions.map(({ brand, cats }) => (
                <optgroup key={brand.id} label={brand.name}>
                  <option value={`b:${brand.id}`}>{brand.name} — без категории</option>
                  {cats.map((k) => (
                    <option key={k.id} value={`c:${k.id}`}>{optionLabel(k.name, k.depth + 1)}</option>
                  ))}
                </optgroup>
              ))}
            </select>
            <p className="hint">Закупка появится на странице бренда и в выбранной категории бренда. Если поле «Бренд» выше пустое, оно заполнится названием бренда.</p>
          </div>
        )}
        <div>
          <label className="label" htmlFor="shortDescription">Краткое описание</label>
          <input id="shortDescription" name="shortDescription" defaultValue={c?.shortDescription} className="input" />
        </div>
        {!c && (
          <p className="rounded-xl bg-beige px-4 py-3 text-sm">
            Товары, цены и варианты добавляются в каталоге закупки — сразу после её создания.
          </p>
        )}
        <div>
          <label className="label" htmlFor="description">Описание</label>
          <textarea id="description" name="description" defaultValue={c?.description} rows={6} className="input" />
          <p className="hint">Абзацы разделяйте пустой строкой.</p>
        </div>
        <ImageField name="images" label="Обложка и фотографии закупки" defaultValue={c?.images.join("\n")} multiline />
        <div>
          <label className="label" htmlFor="specs">Характеристики</label>
          <textarea id="specs" name="specs" defaultValue={c?.specs.map((s) => `${s.name}: ${s.value}`).join("\n")} rows={4} className="input" />
          <p className="hint">По одной в строке: «Название: значение»</p>
        </div>
      </fieldset>

      <fieldset className="card space-y-4 p-5">
        <legend className="serif px-2 text-xl">Цель и сроки</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="goalType">Что считаем целью</label>
            <select id="goalType" name="goalType" defaultValue={c?.goalType ?? "amount"} className="input">
              {Object.entries(GOAL_TYPES).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="goalTarget">Целевой показатель</label>
            <input id="goalTarget" name="goalTarget" type="number" min={1} defaultValue={c?.goalTarget} required className="input" />
          </div>
          <div>
            <label className="label" htmlFor="maxTarget">Максимальный объём (необязательно)</label>
            <input id="maxTarget" name="maxTarget" type="number" min={1} defaultValue={c?.maxTarget ?? ""} className="input" />
            <p className="hint">В тех же единицах, что и цель.</p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="startsAt">Начало сбора (МСК)</label>
            <input id="startsAt" name="startsAt" type="datetime-local" defaultValue={toMskInput(c?.startsAt ?? new Date())} required className="input" />
          </div>
          <div>
            <label className="label" htmlFor="endsAt">Окончание сбора (МСК)</label>
            <input id="endsAt" name="endsAt" type="datetime-local" defaultValue={c ? toMskInput(c.endsAt) : toMskInput(new Date(Date.now() + 7 * 86400000))} required className="input" />
          </div>
        </div>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="closeOnGoal" defaultChecked={c?.closeOnGoal ?? true} className="mt-0.5 h-4 w-4 accent-[#73765d]" />
          <span>Закрывать сбор сразу при достижении цели (и сразу рассылать реквизиты). Если выключить — приём заказов идёт до даты окончания.</span>
        </label>
      </fieldset>

      <fieldset className="card space-y-4 p-5">
        <legend className="serif px-2 text-xl">Условия</legend>
        <div>
          <span className="label">Способы получения</span>
          <div className="flex flex-wrap gap-4">
            {Object.entries(DELIVERY_METHODS).map(([k, v]) => (
              <label key={k} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="deliveryMethods" value={k} defaultChecked={c ? c.deliveryMethods.includes(k) : true} className="h-4 w-4 accent-[#73765d]" /> {v}
              </label>
            ))}
          </div>
        </div>
        <div>
          <label className="label" htmlFor="deliveryInfo">Условия доставки</label>
          <textarea id="deliveryInfo" name="deliveryInfo" defaultValue={c?.deliveryInfo} className="input" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="estimatedDelivery">Ориентировочные сроки получения</label>
            <input id="estimatedDelivery" name="estimatedDelivery" defaultValue={c?.estimatedDelivery} className="input" placeholder="14–21 день после оплаты" />
          </div>
          {isAdmin && (
            <div>
              <label className="label" htmlFor="organizerId">Организатор</label>
              <select id="organizerId" name="organizerId" defaultValue={c?.organizerId ?? ""} className="input">
                {organizers.map((o) => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </select>
            </div>
          )}
        </div>
        <div>
          <label className="label" htmlFor="refundRules">Правила отмены и возврата</label>
          <textarea id="refundRules" name="refundRules" defaultValue={c?.refundRules} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="paymentInstructions">Реквизиты для оплаты (рассылаются покупателям при достижении цели)</label>
          <textarea id="paymentInstructions" name="paymentInstructions" defaultValue={c?.paymentInstructions} rows={4} className="input" placeholder="Банк, получатель, номер счёта / телефон для СБП, назначение платежа" />
        </div>
        <div>
          <label className="label" htmlFor="supplierInfo">Об организаторе и поставщике</label>
          <textarea id="supplierInfo" name="supplierInfo" defaultValue={c?.supplierInfo} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="faq">Вопросы и ответы</label>
          <textarea id="faq" name="faq" defaultValue={c?.faq.map((f) => `${f.q} | ${f.a}`).join("\n")} rows={3} className="input" />
          <p className="hint">По одной паре в строке: «Вопрос | Ответ»</p>
        </div>
      </fieldset>

      <div className="flex flex-wrap gap-3">
        <button type="submit" name="intent" value="save" className="btn btn-outline">{c ? "Сохранить" : "Создать и добавить товары"}{c && isDraft ? " как черновик" : ""}</button>
        {c && isDraft && <button type="submit" name="intent" value="publish" className="btn btn-primary">Опубликовать</button>}
      </div>
    </ActionForm>
  );
}
