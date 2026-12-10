"use client";

import { useEffect, useMemo, useState } from "react";
import type { CampaignItem, CampaignSection, Category, Product, VariantConfig } from "@/db/schema";
import { quickCreateCategoryAction, saveItemAction, saveProductAction } from "@/app/actions/admin";
import { MAX_PRODUCT_IMAGES } from "@/lib/constants";
import { formatMoney } from "@/lib/format";
import ActionForm from "./ActionForm";
import ImageField from "./ImageField";

type ItemLike = Partial<CampaignItem & Product> & { id?: number };

type ColorEntry = {
  name: string;
  colorHex: string;
  images: string[];
  price: number | null;
};

function parseInitialColorsAndSizes(item?: ItemLike): {
  colors: ColorEntry[];
  sizes: string[];
  colorLabel: string;
  sizeLabel: string;
} {
  const rawLabel = item?.variantLabel ?? "Цвет";
  const labelParts = rawLabel.split("/").map((s) => s.trim());
  const hasTwoLabels = labelParts.length >= 2;
  const colorLabel = labelParts[0] || "Цвет";
  const sizeLabel = labelParts[1] || "Размер";

  const rawConfigs: VariantConfig[] = item?.variantConfigs?.length
    ? item.variantConfigs
    : item?.variants?.length
      ? item.variants.map((name) => ({ name, images: [] }))
      : [];

  if (!rawConfigs.length) {
    return { colors: [], sizes: [], colorLabel, sizeLabel };
  }

  const hasSlash = rawConfigs.some((c) => c.name.includes(" / "));

  if (hasSlash) {
    const colorMap = new Map<string, ColorEntry>();
    const sizeSet = new Set<string>();

    for (const cfg of rawConfigs) {
      const idx = cfg.name.indexOf(" / ");
      if (idx > 0) {
        const cName = cfg.name.slice(0, idx).trim();
        const sName = cfg.name.slice(idx + 3).trim();
        if (sName) sizeSet.add(sName);
        if (cName && !colorMap.has(cName)) {
          colorMap.set(cName, {
            name: cName,
            colorHex: cfg.colorHex || "#73765d",
            images: Array.isArray(cfg.images) ? cfg.images : [],
            price: cfg.price ?? null,
          });
        }
      } else if (cfg.name.trim() && !colorMap.has(cfg.name.trim())) {
        colorMap.set(cfg.name.trim(), {
          name: cfg.name.trim(),
          colorHex: cfg.colorHex || "#73765d",
          images: Array.isArray(cfg.images) ? cfg.images : [],
          price: cfg.price ?? null,
        });
      }
    }

    return {
      colors: Array.from(colorMap.values()),
      sizes: Array.from(sizeSet),
      colorLabel,
      sizeLabel,
    };
  }

  if (!hasTwoLabels && colorLabel.toLowerCase().includes("размер")) {
    return {
      colors: [],
      sizes: rawConfigs.map((c) => c.name),
      colorLabel: "Цвет",
      sizeLabel: colorLabel,
    };
  }

  return {
    colors: rawConfigs.map((c) => ({
      name: c.name,
      colorHex: c.colorHex || "#73765d",
      images: Array.isArray(c.images) ? c.images : [],
      price: c.price ?? null,
    })),
    sizes: [],
    colorLabel,
    sizeLabel,
  };
}

export default function ItemForm({
  campaignId,
  item,
  sections = [],
  categories = [],
  nextSort = 0,
  standalone = false,
  canManageGlobals = false,
  defaultCnyRate = 13,
  defaultUsdRate = 92,
  onDone,
}: {
  campaignId?: number;
  item?: ItemLike;
  sections?: CampaignSection[];
  categories?: Category[];
  nextSort?: number;
  standalone?: boolean;
  canManageGlobals?: boolean;
  defaultCnyRate?: number;
  defaultUsdRate?: number;
  onDone?: () => void;
}) {
  const k = item?.id ? `i${item.id}` : "new";
  const initialParsed = useMemo(() => parseInitialColorsAndSizes(item), [item]);

  // Категории и подкатегории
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

  // Цвета и Размеры раздельно
  const [colorLabel, setColorLabel] = useState(initialParsed.colorLabel);
  const [sizeLabel, setSizeLabel] = useState(initialParsed.sizeLabel);
  const [colors, setColors] = useState<ColorEntry[]>(initialParsed.colors);
  const [sizes, setSizes] = useState<string[]>(initialParsed.sizes);

  const [newColorName, setNewColorName] = useState("");
  const [newSizeInput, setNewSizeInput] = useState("");

  // Калькулятор себестоимости, веса и итоговой цены
  const [weightKg, setWeightKg] = useState<string>(item?.weightGrams ? String(item.weightGrams / 1000) : "");
  const [priceCny, setPriceCny] = useState<string>("");
  const [cnyRate, setCnyRate] = useState<number>(defaultCnyRate);
  const [usdRate, setUsdRate] = useState<number>(defaultUsdRate);
  const [deliveryUsdPerKg, setDeliveryUsdPerKg] = useState<number>(3.5);
  const [acquiringPct, setAcquiringPct] = useState<number>(0.7);
  const [taxPct, setTaxPct] = useState<number>(6);
  const [profitPct, setProfitPct] = useState<number>(20);
  const [supplierCardPct, setSupplierCardPct] = useState<number>(0);
  const [referralPct, setReferralPct] = useState<number>(1);
  const [calcOpen, setCalcOpen] = useState<boolean>(!item?.id);

  const [finalPriceRub, setFinalPriceRub] = useState<string>(item?.price ? String(item.price) : "");

  // Автоматический расчёт по формуле пользователя
  const calc = useMemo(() => {
    const w = parseFloat(weightKg.replace(",", ".")) || 0;
    const cny = parseFloat(priceCny.replace(",", ".")) || 0;
    if (cny <= 0) return null;

    const goodsRub = cny * cnyRate * (1 + supplierCardPct / 100);
    const deliveryRub = w * deliveryUsdPerKg * usdRate;
    const costRub = goodsRub + deliveryRub;

    const denom = 1 - (acquiringPct + taxPct + profitPct) / 100;
    if (denom <= 0.05) return null;

    const sellingPrice = Math.ceil(costRub / denom);
    const grossProfit = sellingPrice * (profitPct / 100);
    const referralCost = grossProfit * (referralPct / 100);
    const realProfit = Math.round(grossProfit - referralCost);

    return {
      costRub: Math.round(costRub),
      deliveryRub: Math.round(deliveryRub),
      sellingPrice,
      realProfit,
    };
  }, [weightKg, priceCny, cnyRate, usdRate, deliveryUsdPerKg, acquiringPct, taxPct, profitPct, supplierCardPct, referralPct]);

  // Автоподстановка рассчитанной цены в поле «Цена закупки, ₽» при вводе цены в юанях или веса
  useEffect(() => {
    if (calc && calc.sellingPrice > 0) {
      setFinalPriceRub(String(calc.sellingPrice));
    }
  }, [calc]);

  const rootCats = catList.filter((c) => !c.parentId);
  const subCats = categoryId ? catList.filter((c) => c.parentId === Number(categoryId)) : [];

  const combinedVariantLabel = useMemo(() => {
    if (colors.length > 0 && sizes.length > 0) return `${colorLabel || "Цвет"} / ${sizeLabel || "Размер"}`;
    if (sizes.length > 0) return sizeLabel || "Размер";
    return colorLabel || "Цвет";
  }, [colors.length, sizes.length, colorLabel, sizeLabel]);

  const combinedConfigs = useMemo<VariantConfig[]>(() => {
    if (colors.length > 0 && sizes.length > 0) {
      const out: VariantConfig[] = [];
      for (const c of colors) {
        for (const s of sizes) {
          out.push({
            name: `${c.name} / ${s}`,
            colorHex: c.colorHex,
            images: c.images,
            price: c.price,
          });
        }
      }
      return out;
    }
    if (colors.length > 0) {
      return colors.map((c) => ({
        name: c.name,
        colorHex: c.colorHex,
        images: c.images,
        price: c.price,
      }));
    }
    if (sizes.length > 0) {
      return sizes.map((s) => ({
        name: s,
        images: [],
        price: null,
      }));
    }
    return [];
  }, [colors, sizes]);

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

  function addColor() {
    const name = newColorName.trim().replace(/\s*\/\s*/g, "-");
    if (!name) return;
    if (colors.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      setNewColorName("");
      return;
    }
    setColors((prev) => [...prev, { name, colorHex: "#73765d", images: [], price: null }]);
    setNewColorName("");
  }

  function togglePhotoForColor(cIdx: number, url: string) {
    setColors((prev) =>
      prev.map((cfg, idx) => {
        if (idx !== cIdx) return cfg;
        const exists = cfg.images.includes(url);
        return {
          ...cfg,
          images: exists ? cfg.images.filter((u) => u !== url) : [...cfg.images, url],
        };
      }),
    );
  }

  function updateColorField(cIdx: number, patch: Partial<ColorEntry>) {
    setColors((prev) => prev.map((cfg, idx) => (idx === cIdx ? { ...cfg, ...patch } : cfg)));
  }

  function removeColor(cIdx: number) {
    setColors((prev) => prev.filter((_, idx) => idx !== cIdx));
  }

  function addSizes() {
    const parts = newSizeInput
      .split(/[,;\n]/)
      .map((s) => s.trim().replace(/\s*\/\s*/g, "-"))
      .filter(Boolean);
    if (!parts.length) return;
    setSizes((prev) => {
      const existingLower = new Set(prev.map((x) => x.toLowerCase()));
      const next = [...prev];
      for (const p of parts) {
        if (!existingLower.has(p.toLowerCase())) {
          existingLower.add(p.toLowerCase());
          next.push(p);
        }
      }
      return next;
    });
    setNewSizeInput("");
  }

  function removeSize(sIdx: number) {
    setSizes((prev) => prev.filter((_, idx) => idx !== sIdx));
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
      <input type="hidden" name="variantLabel" value={combinedVariantLabel} />
      <input type="hidden" name="variantConfigsJson" value={JSON.stringify(combinedConfigs)} />

      <div>
        <label className="label" htmlFor={`${k}-title`}>Название товара</label>
        <input id={`${k}-title`} name="title" defaultValue={item?.title} required className="input" />
      </div>

      {/* Выбор категории и подкатегории */}
      <div className="grid gap-4 rounded-xl bg-beige/60 p-3 sm:grid-cols-2">
        <div>
          <div className="flex items-center justify-between">
            <label className="label !mb-1" htmlFor={`${k}-cat`}>Категория товара</label>
            {canManageGlobals && (
              <button type="button" onClick={() => setNewCatOpen((v) => !v)} className="text-xs font-medium text-olive underline">
                {newCatOpen ? "Отмена" : "+ Новая категория"}
              </button>
            )}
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
          {canManageGlobals && newCatOpen && (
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
            {canManageGlobals && categoryId && (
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
          {canManageGlobals && newSubOpen && categoryId && (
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

      {/* БЛОК 1: Цвета с привязкой фото */}
      <div className="space-y-3 rounded-xl border border-line p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h4 className="text-sm font-semibold">1. Цвета товара (необязательно)</h4>
            <p className="text-xs text-muted">Добавьте цвета и отметьте, какие из загруженных фото относятся к каждому цвету.</p>
          </div>
          <div className="w-40">
            <label className="label !text-xs" htmlFor={`${k}-clabel`}>Подпись параметра</label>
            <input
              id={`${k}-clabel`}
              value={colorLabel}
              onChange={(e) => setColorLabel(e.target.value)}
              className="input !min-h-9 text-sm"
              placeholder="Цвет"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            value={newColorName}
            onChange={(e) => setNewColorName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addColor();
              }
            }}
            placeholder="Например: Бежевый, Чёрный, Синий..."
            className="input !min-h-10 min-w-0 flex-1"
          />
          <button type="button" onClick={addColor} className="btn btn-outline btn-sm">
            + Добавить цвет
          </button>
        </div>

        {colors.length > 0 && (
          <div className="space-y-3 pt-2">
            {colors.map((cfg, idx) => (
              <div key={cfg.name + idx} className="space-y-2 rounded-lg bg-beige/50 p-3">
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="color"
                    value={cfg.colorHex || "#73765d"}
                    onChange={(e) => updateColorField(idx, { colorHex: e.target.value })}
                    title="Цвет кружка для покупателя"
                    className="h-8 w-8 cursor-pointer rounded border border-line bg-white p-0.5"
                  />
                  <input
                    value={cfg.name}
                    onChange={(e) => updateColorField(idx, { name: e.target.value.replace(/\s*\/\s*/g, "-") })}
                    className="input !min-h-9 !w-48 bg-white text-sm font-medium"
                  />
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-muted">Цена (если отличается):</span>
                    <input
                      type="number"
                      min={1}
                      value={cfg.price ?? ""}
                      onChange={(e) => updateColorField(idx, { price: e.target.value ? Number(e.target.value) : null })}
                      placeholder="Базовая"
                      className="input !min-h-9 !w-28 bg-white text-sm"
                    />
                  </div>
                  <button type="button" onClick={() => removeColor(idx)} className="ml-auto text-xs text-[#8a3a28] underline">
                    Удалить
                  </button>
                </div>

                {urls.length > 0 ? (
                  <div>
                    <p className="mb-1.5 text-xs text-muted">Нажмите на фото, чтобы привязать их к цвету «{cfg.name}»:</p>
                    <div className="flex flex-wrap gap-2">
                      {urls.map((u, pIdx) => {
                        const checked = cfg.images.includes(u);
                        return (
                          <button
                            key={u + pIdx}
                            type="button"
                            onClick={() => togglePhotoForColor(idx, u)}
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

      {/* БЛОК 2: Размеры */}
      <div className="space-y-3 rounded-xl border border-line p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h4 className="text-sm font-semibold">2. Размеры товара (необязательно)</h4>
            <p className="text-xs text-muted">
              Укажите размеры через запятую или по одному (например: S, M, L, XL или 42, 44, 46).
            </p>
          </div>
          <div className="w-40">
            <label className="label !text-xs" htmlFor={`${k}-slabel`}>Подпись параметра</label>
            <input
              id={`${k}-slabel`}
              value={sizeLabel}
              onChange={(e) => setSizeLabel(e.target.value)}
              className="input !min-h-9 text-sm"
              placeholder="Размер"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            value={newSizeInput}
            onChange={(e) => setNewSizeInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addSizes();
              }
            }}
            placeholder="Например: S, M, L, XL или 140×200, 160×200..."
            className="input !min-h-10 min-w-0 flex-1"
          />
          <button type="button" onClick={addSizes} className="btn btn-outline btn-sm">
            + Добавить размер
          </button>
        </div>

        {sizes.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {sizes.map((sz, idx) => (
              <span
                key={sz + idx}
                className="inline-flex items-center gap-2 rounded-full border border-line bg-beige/60 px-3 py-1 text-sm font-medium"
              >
                <span>{sz}</span>
                <button
                  type="button"
                  onClick={() => removeSize(idx)}
                  aria-label={`Удалить размер ${sz}`}
                  className="text-xs text-[#8a3a28] hover:underline"
                >
                  ✕
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* ВЕС ТОВАРА (отдельной строкой, всегда запрашивается) */}
      <div>
        <input type="hidden" name="weightGrams" value={weightKg ? String(Math.round((parseFloat(weightKg.replace(",", ".")) || 0) * 1000)) : ""} />
        <label className="label" htmlFor={`${k}-weight`}>Вес товара, кг (для стопа по весу и расчёта доставки $3.5/кг)</label>
        <input
          id={`${k}-weight`}
          name="weightKg"
          type="number"
          step="0.01"
          min="0"
          value={weightKg}
          onChange={(e) => setWeightKg(e.target.value)}
          required={!item?.id}
          placeholder="Например: 0.45"
          className="input"
        />
      </div>

      {/* КАЛЬКУЛЯТОР ИТОГОВОЙ ЦЕНЫ ИЗ ЮАНЕЙ + ДОСТАВКА + НАЛОГИ + ПРИБЫЛЬ */}
      <div className="rounded-xl border border-olive/40 bg-beige/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold">Авторасчёт цены из юаней (¥) и доставки ($3.5/кг)</h4>
            <p className="text-xs text-muted">
              Курсы ЦБ +3%: 1 ¥ = {cnyRate} ₽ · 1 $ = {usdRate} ₽
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCalcOpen((v) => !v)}
            className="text-xs font-medium text-olive underline"
          >
            {calcOpen ? "Скрыть параметры расчёта ▲" : "Настроить коэффициенты ▼"}
          </button>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label !text-xs" htmlFor={`${k}-cny`}>Цена у поставщика, ¥ (юани)</label>
            <input
              id={`${k}-cny`}
              type="number"
              step="0.01"
              min="0"
              value={priceCny}
              onChange={(e) => setPriceCny(e.target.value)}
              placeholder="Например: 45"
              className="input !min-h-9 bg-white text-sm"
            />
          </div>
          <div>
            <label className="label !text-xs" htmlFor={`${k}-profit`}>Желаемая прибыль, %</label>
            <input
              id={`${k}-profit`}
              type="number"
              step="0.5"
              min="0"
              max="80"
              value={profitPct}
              onChange={(e) => setProfitPct(Number(e.target.value) || 0)}
              className="input !min-h-9 bg-white text-sm"
            />
          </div>
        </div>

        {calcOpen && (
          <div className="mt-3 grid gap-2.5 border-t border-line pt-3 sm:grid-cols-3">
            <div>
              <label className="label !text-[11px]">Курс юаня (1 ¥ = ? ₽)</label>
              <input
                type="number"
                step="0.01"
                value={cnyRate}
                onChange={(e) => setCnyRate(Number(e.target.value) || 0)}
                className="input !min-h-8 bg-white text-xs"
              />
            </div>
            <div>
              <label className="label !text-[11px]">Курс доллара (1 $ = ? ₽)</label>
              <input
                type="number"
                step="0.01"
                value={usdRate}
                onChange={(e) => setUsdRate(Number(e.target.value) || 0)}
                className="input !min-h-8 bg-white text-xs"
              />
            </div>
            <div>
              <label className="label !text-[11px]">Доставка за 1 кг, $</label>
              <input
                type="number"
                step="0.1"
                value={deliveryUsdPerKg}
                onChange={(e) => setDeliveryUsdPerKg(Number(e.target.value) || 0)}
                className="input !min-h-8 bg-white text-xs"
              />
            </div>
            <div>
              <label className="label !text-[11px]">Эквайринг СБП, %</label>
              <input
                type="number"
                step="0.1"
                value={acquiringPct}
                onChange={(e) => setAcquiringPct(Number(e.target.value) || 0)}
                className="input !min-h-8 bg-white text-xs"
              />
            </div>
            <div>
              <label className="label !text-[11px]">Налог УСН, %</label>
              <input
                type="number"
                step="0.5"
                value={taxPct}
                onChange={(e) => setTaxPct(Number(e.target.value) || 0)}
                className="input !min-h-8 bg-white text-xs"
              />
            </div>
            <div>
              <label className="label !text-[11px]">Комиссия картой / Реф., %</label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  step="0.1"
                  value={supplierCardPct}
                  onChange={(e) => setSupplierCardPct(Number(e.target.value) || 0)}
                  title="Комиссия за оплату поставщику (%)"
                  className="input !min-h-8 bg-white text-xs"
                />
                <input
                  type="number"
                  step="0.1"
                  value={referralPct}
                  onChange={(e) => setReferralPct(Number(e.target.value) || 0)}
                  title="Реферальные выплаты (% от прибыли)"
                  className="input !min-h-8 bg-white text-xs"
                />
              </div>
            </div>
          </div>
        )}

        {calc && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-2.5 text-xs">
            <span>
              Себестоимость: <strong>{formatMoney(calc.costRub)}</strong>{" "}
              <span className="text-muted">(доставка {formatMoney(calc.deliveryRub)})</span>
            </span>
            <span>
              Итоговая цена: <strong className="text-sm text-ink">{formatMoney(calc.sellingPrice)}</strong>
            </span>
            <span className="text-olive">
              Реальная прибыль (после реф. {referralPct}%): <strong>{formatMoney(calc.realProfit)}</strong>
            </span>
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`${k}-price`}>Итоговая цена для покупателя, ₽</label>
          <input
            id={`${k}-price`}
            name="price"
            type="number"
            min={1}
            value={finalPriceRub}
            onChange={(e) => setFinalPriceRub(e.target.value)}
            required
            className="input"
          />
        </div>
        <div>
          <label className="label" htmlFor={`${k}-retail`}>Розничная цена (для показа выгоды), ₽</label>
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

      {canManageGlobals && !standalone && !item?.id && (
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
