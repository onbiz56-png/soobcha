"use client";

import { useState } from "react";
import type { Campaign, Category } from "@/db/schema";
import { flattenTree, optionLabel } from "@/lib/category-tree";
import { saveCampaignAction } from "@/app/actions/admin";
import { DELIVERY_METHODS, GOAL_TYPES, MAX_PRODUCT_IMAGES } from "@/lib/constants";
import ActionForm from "./ActionForm";
import ImageField from "./ImageField";

export const toMskInput = (d: Date | string | null | undefined) => {
  const date = d instanceof Date ? d : d ? new Date(d) : new Date();
  const safe = Number.isNaN(date.getTime()) ? new Date() : date;
  return new Date(safe.getTime() + 3 * 3600000).toISOString().slice(0, 16);
};

type SectionKey = "basic" | "goal" | "terms";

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
  const [useCustomTerms, setUseCustomTerms] = useState(c?.useCustomTerms ?? false);

  // Состояние сворачивания разделов: при создании открыт 1-й раздел, остальные компактно свёрнуты
  const [openSections, setOpenSections] = useState<Record<SectionKey, boolean>>({
    basic: true,
    goal: !c,
    terms: false,
  });
  const [completedSections, setCompletedSections] = useState<Record<SectionKey, boolean>>({
    basic: !!c,
    goal: !!c,
    terms: !!c,
  });

  // Превью заголовков для свёрнутых разделов
  const [titlePreview, setTitlePreview] = useState(c?.title ?? "");
  const [goalPreview, setGoalPreview] = useState(c?.goalTarget ? `${c.goalTarget}` : "");

  const toggleSection = (key: SectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const completeAndNext = (current: SectionKey, next?: SectionKey) => {
    setCompletedSections((prev) => ({ ...prev, [current]: true }));
    setOpenSections((prev) => ({
      ...prev,
      [current]: false,
      ...(next ? { [next]: true } : {}),
    }));
  };

  const safeImages = Array.isArray(c?.images) ? c.images : [];
  const safeSpecs = Array.isArray(c?.specs) ? c.specs : [];
  const safeMethods = Array.isArray(c?.deliveryMethods) ? c.deliveryMethods : [];
  const safeFaq = Array.isArray(c?.faq) ? c.faq : [];

  return (
    <ActionForm action={saveCampaignAction} submit="Сохранить" hideSubmit className="space-y-3">
      {c && <input type="hidden" name="id" value={c.id} />}

      {/* РАЗДЕЛ 1: ОСНОВНОЕ */}
      <div className="card overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection("basic")}
          className="flex w-full items-center justify-between gap-3 bg-beige/40 px-4 py-3 text-left transition hover:bg-beige/70"
        >
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                completedSections.basic ? "bg-olive text-white" : "border border-olive text-olive"
              }`}
            >
              {completedSections.basic ? "✓" : "1"}
            </span>
            <div>
              <span className="serif text-lg font-medium">Основное</span>
              {!openSections.basic && titlePreview && (
                <p className="text-xs text-muted">{titlePreview}</p>
              )}
            </div>
          </div>
          <span className="text-xs font-medium text-olive">
            {openSections.basic ? "Свернуть ▲" : "Развернуть ▼"}
          </span>
        </button>

        <div className={openSections.basic ? "space-y-3.5 p-4" : "hidden"}>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="title">Название</label>
              <input
                id="title"
                name="title"
                defaultValue={c?.title}
                onChange={(e) => setTitlePreview(e.target.value)}
                required
                className="input"
                placeholder="Например: Детские кроссовки"
              />
            </div>
            <div>
              <label className="label" htmlFor="campaignNumber">Номер закупки</label>
              <input
                id="campaignNumber"
                name="campaignNumber"
                type="number"
                min={1}
                defaultValue={c?.campaignNumber ?? ""}
                placeholder="Авто (1, 2...)"
                className="input"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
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
                <option value="">Не привязывать к бренду (общий каталог)</option>
                {brandOptions.map(({ brand, cats }) => (
                  <optgroup key={brand.id} label={brand.name}>
                    <option value={`b:${brand.id}`}>{brand.name} — без категории</option>
                    {cats.map((k) => (
                      <option key={k.id} value={`c:${k.id}`}>{optionLabel(k.name, k.depth + 1)}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="label" htmlFor="shortDescription">Краткое описание</label>
            <input id="shortDescription" name="shortDescription" defaultValue={c?.shortDescription} className="input" />
          </div>
          <div>
            <label className="label" htmlFor="description">Полное описание</label>
            <textarea id="description" name="description" defaultValue={c?.description} rows={3} className="input" />
          </div>
          <ImageField name="images" label="Обложка и фотографии закупки" defaultValue={safeImages.join("\n")} multiline max={MAX_PRODUCT_IMAGES} />
          <div>
            <label className="label" htmlFor="specs">Характеристики (по одной в строке: «Название: значение»)</label>
            <textarea id="specs" name="specs" defaultValue={safeSpecs.map((s) => `${s.name}: ${s.value}`).join("\n")} rows={2} className="input" />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-line pt-3">
            {c && (
              <button type="submit" name="intent" value="save" className="btn btn-outline btn-sm">
                Сохранить изменения
              </button>
            )}
            <button
              type="button"
              onClick={() => completeAndNext("basic", "goal")}
              className="btn btn-primary btn-sm"
            >
              Готово — свернуть и далее →
            </button>
          </div>
        </div>
      </div>

      {/* РАЗДЕЛ 2: ЦЕЛЬ И СРОКИ */}
      <div className="card overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection("goal")}
          className="flex w-full items-center justify-between gap-3 bg-beige/40 px-4 py-3 text-left transition hover:bg-beige/70"
        >
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                completedSections.goal ? "bg-olive text-white" : "border border-olive text-olive"
              }`}
            >
              {completedSections.goal ? "✓" : "2"}
            </span>
            <div>
              <span className="serif text-lg font-medium">Цель и сроки</span>
              {!openSections.goal && goalPreview && (
                <p className="text-xs text-muted">Цель: {goalPreview}</p>
              )}
            </div>
          </div>
          <span className="text-xs font-medium text-olive">
            {openSections.goal ? "Свернуть ▲" : "Развернуть ▼"}
          </span>
        </button>

        <div className={openSections.goal ? "space-y-3.5 p-4" : "hidden"}>
          <div className="grid gap-3 sm:grid-cols-2">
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
              <input
                id="goalTarget"
                name="goalTarget"
                type="number"
                min={1}
                defaultValue={c?.goalTarget}
                onChange={(e) => setGoalPreview(e.target.value)}
                required
                className="input"
              />
              <p className="hint">Для «Вес» указывайте граммы: 15 кг = 15000. Стоп — при наборе веса, доставка — через 35 дней после стопа.</p>
            </div>
            <div>
              <label className="label" htmlFor="maxTarget">Максимальный объём (необязательно)</label>
              <input id="maxTarget" name="maxTarget" type="number" min={1} defaultValue={c?.maxTarget ?? ""} className="input" />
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
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="startsAt">Начало сбора (МСК)</label>
              <input id="startsAt" name="startsAt" type="datetime-local" defaultValue={toMskInput(c?.startsAt ?? new Date())} required className="input" />
            </div>
            <div>
              <label className="label" htmlFor="endsAt">Окончание сбора (МСК)</label>
              <input id="endsAt" name="endsAt" type="datetime-local" defaultValue={c ? toMskInput(c.endsAt) : toMskInput(new Date(Date.now() + 7 * 86400000))} required className="input" />
            </div>
          </div>
          <label className="flex items-start gap-2.5 text-sm">
            <input type="checkbox" name="closeOnGoal" defaultChecked={c?.closeOnGoal ?? true} className="mt-0.5 h-4 w-4 accent-[#73765d]" />
            <span>Закрывать сбор сразу при достижении цели.</span>
          </label>

          <div className="flex items-center justify-end gap-2 border-t border-line pt-3">
            {c && (
              <button type="submit" name="intent" value="save" className="btn btn-outline btn-sm">
                Сохранить изменения
              </button>
            )}
            <button
              type="button"
              onClick={() => completeAndNext("goal", "terms")}
              className="btn btn-primary btn-sm"
            >
              Готово — свернуть раздел →
            </button>
          </div>
        </div>
      </div>

      {/* РАЗДЕЛ 3: УСЛОВИЯ ЗАКУПКИ */}
      <div className="card overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection("terms")}
          className="flex w-full items-center justify-between gap-3 bg-beige/40 px-4 py-3 text-left transition hover:bg-beige/70"
        >
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                completedSections.terms ? "bg-olive text-white" : "border border-olive text-olive"
              }`}
            >
              {completedSections.terms ? "✓" : "3"}
            </span>
            <div>
              <span className="serif text-lg font-medium">Условия закупки</span>
              {!openSections.terms && (
                <p className="text-xs text-muted">
                  {useCustomTerms ? "Индивидуальные условия" : "Используются общие условия сайта"}
                </p>
              )}
            </div>
          </div>
          <span className="text-xs font-medium text-olive">
            {openSections.terms ? "Свернуть ▲" : "Развернуть ▼"}
          </span>
        </button>

        <div className={openSections.terms ? "space-y-3.5 p-4" : "hidden"}>
          <label className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              name="useCustomTerms"
              checked={useCustomTerms}
              onChange={(e) => setUseCustomTerms(e.target.checked)}
              className="h-4 w-4 accent-[#73765d]"
            />
            <span>Задать индивидуальные условия только для этой закупки (иначе используются общие из раздела «Условия»)</span>
          </label>

          {useCustomTerms && (
            <div className="space-y-3 border-t border-line pt-3">
              <div>
                <span className="label">Способы получения</span>
                <div className="flex flex-wrap gap-4">
                  {Object.entries(DELIVERY_METHODS).map(([k, v]) => (
                    <label key={k} className="flex items-center gap-2 text-sm">
                      <input type="checkbox" name="deliveryMethods" value={k} defaultChecked={c ? safeMethods.includes(k) : true} className="h-4 w-4 accent-[#73765d]" /> {v}
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <label className="label" htmlFor="deliveryInfo">Условия доставки</label>
                <textarea id="deliveryInfo" name="deliveryInfo" defaultValue={c?.deliveryInfo} rows={2} className="input" />
              </div>
              <div>
                <label className="label" htmlFor="estimatedDelivery">Ориентировочные сроки получения</label>
                <input id="estimatedDelivery" name="estimatedDelivery" defaultValue={c?.estimatedDelivery} className="input" placeholder="14–21 день после оплаты" />
              </div>
              <div>
                <label className="label" htmlFor="refundRules">Правила отмены и возврата</label>
                <textarea id="refundRules" name="refundRules" defaultValue={c?.refundRules} rows={2} className="input" />
              </div>
              <div>
                <label className="label" htmlFor="paymentInstructions">Реквизиты для оплаты</label>
                <textarea id="paymentInstructions" name="paymentInstructions" defaultValue={c?.paymentInstructions} rows={2} className="input" />
              </div>
              <div>
                <label className="label" htmlFor="supplierInfo">Об организаторе и поставщике</label>
                <textarea id="supplierInfo" name="supplierInfo" defaultValue={c?.supplierInfo} rows={2} className="input" />
              </div>
              <div>
                <label className="label" htmlFor="faq">Вопросы и ответы (Вопрос | Ответ)</label>
                <textarea id="faq" name="faq" defaultValue={safeFaq.map((f) => `${f.q} | ${f.a}`).join("\n")} rows={2} className="input" />
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-line pt-3">
            <button
              type="button"
              onClick={() => completeAndNext("terms")}
              className="btn btn-outline btn-sm"
            >
              Свернуть раздел
            </button>
          </div>
        </div>
      </div>

      {/* ИТОГОВАЯ КНОПКА СОХРАНЕНИЯ ЗАКУПКИ */}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button type="submit" name="intent" value="save" className="btn btn-primary">
          {c ? "Сохранить закупку" : "Создать и перейти к добавлению товаров"}{c && isDraft ? " (черновик)" : ""}
        </button>
        {c && isDraft && (
          <button type="submit" name="intent" value="publish" className="btn btn-outline">
            Опубликовать
          </button>
        )}
      </div>
    </ActionForm>
  );
}
