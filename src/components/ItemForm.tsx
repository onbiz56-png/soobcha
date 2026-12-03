"use client";

import { useState } from "react";
import type { CampaignItem, CampaignSection, Category, Product, VariantConfig } from "@/db/schema";
import { quickCreateCategoryAction, saveItemAction, saveProductAction } from "@/app/actions/admin";
import { MAX_PRODUCT_IMAGES } from "@/lib/constants";
import ActionForm from "./ActionForm";
import ImageField from "./ImageField";

type ItemLike = Partial<CampaignItem & Product> & { id?: number };

export default function ItemForm({
  campaignId,
  item,
  sections = [],
  categories = [],
  nextSort = 0,
  standalone = false,
  onDone,
}: {
  campaignId?: number;
  item?: ItemLike;
  sections?: CampaignSection[];
  categories?: Category[];
  nextSort?: number;
  standalone?: boolean;
  onDone?: () => void;
}) {
  const k = item?.id ? `i${item.id}` : "new";

  // Категории и подкатегории с возможностью создать на лету
  const [catList, setCatList] = useState<Category[]>(categories);
  const [categoryId, setCategoryId] = useState<string>(item?.categoryId ? String(item.categoryId) : "");
  const [subcategoryId, setSubcategoryId] = useState<string>(item?.subcategoryId ? String(item.subcategoryId) : "");

  const [newCatOpen, setNewCatOpen] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newSubOpen, setNewSubOpen] = useState(false);
  const [newSubName, setNewSubName] = useState("");
  const [catBusy, setCatBusy] = useState(false);
  const [catMsg, setCatMsg] = useState("");

  // Фото товара (до 15 шт)
  const [urls, setUrls] = useState<string[]>(item?.images ?? []);

  // Конфигурации цветов / вариантов с привязкой конкретных фото
  const [configs, setConfigs] = useState<VariantConfig[]>(() => {
    if (item?.variantConfigs?.length) return item.variantConfigs;
    if (item?.variants?.length) return item.variants.map((name) => ({ name, images: [] }));
    return [];
  });
  const [newVariantName, setNewVariantName] = useState("");

  const rootCats = catList.filter((c) => !c.parentId);
  const subCats = categoryId ? catList.filter((c) => c.parentId === Number(categoryId)) : [];

  async function handleCreateCategory(isSub: boolean) {
    const raw = isSub ? newSubName : newCatName;
    if (raw.trim().length < 2) return setCatMsg("Введите минимум 2 символа");
    setCatBusy(true);
    setCatMsg("");
    const parentId = isSub && categoryId ? Number(categoryId) : null;
    const res = await quickCreateCategoryAction(raw, parentId);
    setCatBusy(false);
    if ("error" in res && res.error) {
      setCatMsg(res.error);
      return;
    }
    if ("category" in res && res.category) {
      const created = res.category;
      setCatList((prev) => (prev.some((c) => c.id === created.id) ? prev : [...prev, created]));
      if (isSub) {
        setSubcategoryId(String(created.id));
        setNewSubName("");
        setNewSubOpen(false);
      } else {
        setCategoryId(String(created.id));
        setSubcategoryId("");
        setNewCatName("");
        setNewCatOpen(false);
      }
      if (res.existed) setCatMsg(`Выбрана существующая категория «${created.name}»`);
    }
  }

  function addVariantConfig() {
    const name = newVariantName.trim();
    if (!name) return;
    if (configs.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      setNewVariantName("");
      return;
    }
    setConfigs((prev) => [...prev, { name, colorHex: "#73765d", images: [], price: null }]);
    setNewVariantName("");
  }

  function togglePhotoForVariant(vIdx: number, url: string) {
    setConfigs((prev) =>
      prev.map((cfg, idx) => {
        if (idx !== vIdx) return cfg;
        const exists = cfg.images.includes(url);
        return {
          ...cfg,
          images: exists ? cfg.images.filter((u) => u !== url) : [...cfg.images, url],
        };
      }),
    );
  }

  function updateVariantField(vIdx: number, patch: Partial<VariantConfig>) {
    setConfigs((prev) => prev.map((cfg, idx) => (idx === vIdx ? { ...cfg, ...patch } : cfg)));
  }

  function removeVariant(vIdx: number) {
    setConfigs((prev) => prev.filter((_, idx) => idx !== vIdx));
  }

  const action = standalone ? saveProductAction : saveItemAction;

  return (
    <ActionForm
      action={action}
      submit={item?.id ? "Сохранить товар" : standalone ? "Создать товар на складе" : "Добавить товар"}
      className="space-y-4"
    >
      {!standalone && campaignId && <input type="hidden" name="campaignId" value={campaignId} />}
      {item?.id && <input type="hidden" name="id" value={item.id} />}
      <input type="hidden" name="variantConfigsJson" value={JSON.stringify(configs)} />

      <div>
        <label className="label" htmlFor={`${k}-title`}>Название товара</label>
        <input id={`${k}-title`} name="title" defaultValue={item?.title} required className="input" />
      </div>

      {/* П. 1: Выбор категории и подкатегории с возможностью создать сразу без дублей */}
      <div className="grid gap-4 rounded-xl bg-beige/60 p-3 sm:grid-cols-2">
        <div>
          <div className="flex items-center justify-between">
            <label className="label !mb-1" htmlFor={`${k}-cat`}>Категория товара</label>
            <button type="button" onClick={() => setNewCatOpen((v) => !v)} className="text-xs font-medium text-olive underline">
              {newCatOpen ? "Отмена" : "+ Новая категория"}
            </button>
          </div>
          <select
            id={`${k}-cat`}
            name="categoryId"
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setSubcategoryId("");
            }}
            className="input bg-white"
          >
            <option value="">Без категории</option>
            {rootCats.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          {newCatOpen && (
            <div className="mt-2 flex gap-2">
              <input
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="Название категории"
                className="input !min-h-9 bg-white text-sm"
              />
              <button type="button" disabled={catBusy} onClick={() => handleCreateCategory(false)} className="btn btn-primary btn-sm shrink-0">
                Создать
              </button>
            </div>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label className="label !mb-1" htmlFor={`${k}-subcat`}>Подкатегория</label>
            {categoryId && (
              <button type="button" onClick={() => setNewSubOpen((v) => !v)} className="text-xs font-medium text-olive underline">
                {newSubOpen ? "Отмена" : "+ Новая подкатегория"}
              </button>
            )}
          </div>
          <select
            id={`${k}-subcat`}
            name="subcategoryId"
            value={subcategoryId}
            onChange={(e) => setSubcategoryId(e.target.value)}
            disabled={!categoryId}
            className="input bg-white disabled:opacity-60"
          >
            <option value="">{categoryId ? "Без подкатегории" : "Сначала выберите категорию"}</option>
            {subCats.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          {newSubOpen && categoryId && (
            <div className="mt-2 flex gap-2">
              <input
                value={newSubName}
                onChange={(e) => setNewSubName(e.target.value)}
                placeholder="Название подкатегории"
                className="input !min-h-9 bg-white text-sm"
              />
              <button type="button" disabled={catBusy} onClick={() => handleCreateCategory(true)} className="btn btn-primary btn-sm shrink-0">
                Создать
              </button>
            </div>
          )}
        </div>
        {catMsg && <p className="text-xs text-olive sm:col-span-2">{catMsg}</p>}
      </div>

      {!standalone && sections.length > 0 && (
        <div>
          <label className="label" htmlFor={`${k}-section`}>Раздел внутри закупки (необязательно)</label>
          <select id={`${k}-section`} name="sectionId" defaultValue={item?.sectionId ?? ""} className="input">
            <option value="">Без раздела</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
      )}

      <div>
        <label className="label" htmlFor={`${k}-description`}>Описание</label>
        <textarea id={`${k}-description`} name="description" defaultValue={item?.description} rows={3} className="input" />
      </div>

      {/* До 15 фотографий товара */}
      <ImageField
        name="images"
        label={`Фотографии товара (до ${MAX_PRODUCT_IMAGES} шт.)`}
        defaultValue={item?.images?.join("\n") ?? ""}
        multiline
        max={MAX_PRODUCT_IMAGES}
        onChangeUrls={setUrls}
      />

      {/* Цвета / конфигурации с привязкой конкретных фото */}
      <div className="space-y-3 rounded-xl border border-line p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h4 className="text-sm font-semibold">Цвета и конфигурации товара</h4>
            <p className="text-xs text-muted">Добавьте цвета (или варианты) и отметьте, какие из загруженных фото относятся к каждому цвету.</p>
          </div>
          <div className="w-44">
            <label className="label !text-xs" htmlFor={`${k}-vlabel`}>Название параметра</label>
            <input id={`${k}-vlabel`} name="variantLabel" defaultValue={item?.variantLabel ?? "Цвет"} className="input !min-h-9 text-sm" placeholder="Цвет, Размер" />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            value={newVariantName}
            onChange={(e) => setNewVariantName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addVariantConfig();
              }
            }}
            placeholder="Например: Бежевый, Чёрный, Синий..."
            className="input !min-h-10 min-w-0 flex-1"
          />
          <button type="button" onClick={addVariantConfig} className="btn btn-outline btn-sm">
            + Добавить цвет / вариант
          </button>
        </div>

        {configs.length > 0 && (
          <div className="space-y-3 pt-2">
            {configs.map((cfg, idx) => (
              <div key={cfg.name + idx} className="rounded-lg bg-beige/50 p-3 space-y-2">
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="color"
                    value={cfg.colorHex || "#73765d"}
                    onChange={(e) => updateVariantField(idx, { colorHex: e.target.value })}
                    title="Цвет кружка для покупателя"
                    className="h-8 w-8 cursor-pointer rounded border border-line bg-white p-0.5"
                  />
                  <input
                    value={cfg.name}
                    onChange={(e) => updateVariantField(idx, { name: e.target.value })}
                    className="input !min-h-9 !w-48 bg-white text-sm font-medium"
                  />
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-muted">Цена (если отличается):</span>
                    <input
                      type="number"
                      min={1}
                      value={cfg.price ?? ""}
                      onChange={(e) => updateVariantField(idx, { price: e.target.value ? Number(e.target.value) : null })}
                      placeholder="Базовая"
                      className="input !min-h-9 !w-28 bg-white text-sm"
                    />
                  </div>
                  <button type="button" onClick={() => removeVariant(idx)} className="ml-auto text-xs text-[#8a3a28] underline">
                    Удалить
                  </button>
                </div>

                {urls.length > 0 ? (
                  <div>
                    <p className="mb-1.5 text-xs text-muted">Нажмите на фото, чтобы привязать их к варианту «{cfg.name}»:</p>
                    <div className="flex flex-wrap gap-2">
                      {urls.map((u, pIdx) => {
                        const checked = cfg.images.includes(u);
                        return (
                          <button
                            key={u + pIdx}
                            type="button"
                            onClick={() => togglePhotoForVariant(idx, u)}
                            className={`relative h-14 w-14 overflow-hidden rounded-lg border-2 transition ${
                              checked ? "border-olive ring-2 ring-olive/30" : "border-transparent opacity-60 hover:opacity-100"
                            }`}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={u} alt="" className="h-full w-full object-cover" />
                            {checked && (
                              <span className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-olive text-[10px] text-white">
                                ✓
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-muted">Загрузите фотографии выше, чтобы привязать их к этому цвету.</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`${k}-price`}>Цена закупки, ₽</label>
          <input id={`${k}-price`} name="price" type="number" min={1} defaultValue={item?.price} required className="input" />
        </div>
        <div>
          <label className="label" htmlFor={`${k}-retail`}>Розничная цена, ₽</label>
          <input id={`${k}-retail`} name="retailPrice" type="number" min={0} defaultValue={item?.retailPrice ?? ""} className="input" />
        </div>
        {!standalone && (
          <div>
            <label className="label" htmlFor={`${k}-sort`}>Порядок в каталоге</label>
            <input id={`${k}-sort`} name="sortOrder" type="number" defaultValue={item?.sortOrder ?? nextSort} className="input" />
          </div>
        )}
        <label className="flex items-center gap-3 self-end pb-3 text-sm">
          <input type="checkbox" name="isActive" defaultChecked={item?.isActive ?? true} className="h-4 w-4 accent-[#73765d]" />
          Активен (показывать покупателям)
        </label>
      </div>

      {!standalone && !item?.id && (
        <label className="flex items-center gap-2 text-xs text-muted">
          <input type="checkbox" name="saveToLibrary" defaultChecked className="h-4 w-4 accent-[#73765d]" />
          Также сохранить этот товар в общий склад товаров (чтобы использовать в других закупках)
        </label>
      )}
      {onDone && (
        <div className="pt-2">
          <button type="button" onClick={onDone} className="btn btn-outline btn-sm">Закрыть</button>
        </div>
      )}
    </ActionForm>
  );
}
