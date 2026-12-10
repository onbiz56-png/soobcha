"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { CampaignItem, CampaignSection, VariantConfig } from "@/db/schema";
import { formatMoney } from "@/lib/format";
import { CART_EVENT, loadGlobalCart, saveGlobalCart, type GlobalCartEntry } from "@/lib/cart";

export type CartEntry = GlobalCartEntry;

const grid3Style = {
  display: "grid",
  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
  gap: "0.65rem",
};

type ColorOption = {
  name: string;
  colorHex?: string;
  images: string[];
  price?: number | null;
};

type ParsedProductOptions = {
  hasBoth: boolean;
  colorLabel: string;
  sizeLabel: string;
  colors: ColorOption[];
  sizes: string[];
  configs: VariantConfig[];
};

function getConfigs(it: CampaignItem): VariantConfig[] {
  if (Array.isArray(it.variantConfigs) && it.variantConfigs.length) return it.variantConfigs;
  if (Array.isArray(it.variants) && it.variants.length) return it.variants.map((name) => ({ name, images: [] }));
  return [];
}

function parseProductOptions(it: CampaignItem): ParsedProductOptions {
  const configs = getConfigs(it);
  const labelParts = (it.variantLabel || "Вариант").split("/").map((s) => s.trim());
  const colorLabel = labelParts[0] || "Цвет";
  const sizeLabel = labelParts[1] || "Размер";

  const hasSlash = configs.some((c) => c.name.includes(" / "));
  if (hasSlash) {
    const colorMap = new Map<string, ColorOption>();
    const sizeSet = new Set<string>();
    for (const cfg of configs) {
      const idx = cfg.name.indexOf(" / ");
      if (idx > 0) {
        const cName = cfg.name.slice(0, idx).trim();
        const sName = cfg.name.slice(idx + 3).trim();
        if (sName) sizeSet.add(sName);
        if (cName && !colorMap.has(cName)) {
          colorMap.set(cName, {
            name: cName,
            colorHex: cfg.colorHex,
            images: Array.isArray(cfg.images) ? cfg.images : [],
            price: cfg.price,
          });
        }
      }
    }
    return {
      hasBoth: true,
      colorLabel,
      sizeLabel,
      colors: Array.from(colorMap.values()),
      sizes: Array.from(sizeSet),
      configs,
    };
  }

  return {
    hasBoth: false,
    colorLabel,
    sizeLabel,
    colors: configs.map((c) => ({
      name: c.name,
      colorHex: c.colorHex,
      images: Array.isArray(c.images) ? c.images : [],
      price: c.price,
    })),
    sizes: [],
    configs,
  };
}

export default function CampaignCatalog({
  slug,
  campaignId,
  items,
  sections,
  canJoin,
}: {
  slug: string;
  campaignId: number;
  items: CampaignItem[];
  sections: CampaignSection[];
  canJoin: boolean;
}) {
  const [activeItem, setActiveItem] = useState<CampaignItem | null>(null);
  const [selectedColorIdx, setSelectedColorIdx] = useState<number>(0);
  const [selectedSizeIdx, setSelectedSizeIdx] = useState<number>(0);
  const [activePhotoIdx, setActivePhotoIdx] = useState<number>(0);
  const [modalQty, setModalQty] = useState<number>(1);
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    const sync = () => setCart(loadGlobalCart().filter((c) => c.campaignId === campaignId));
    sync();
    window.addEventListener(CART_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CART_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [campaignId]);

  function saveCart(next: CartEntry[]) {
    // next — только позиции этой закупки; сохраняем общую корзину целиком
    const all = loadGlobalCart().filter((c) => c.campaignId !== campaignId);
    const merged = [...all, ...next];
    setCart(next);
    saveGlobalCart(merged);
  }

  if (!items.length) return null;

  const groups: { section: CampaignSection | null; items: CampaignItem[] }[] = [];
  for (const sec of sections) {
    const list = items.filter((i) => i.sectionId === sec.id);
    if (list.length) groups.push({ section: sec, items: list });
  }
  const known = new Set(sections.map((s) => s.id));
  const rest = items.filter((i) => i.sectionId == null || !known.has(i.sectionId));
  if (rest.length) groups.push({ section: null, items: rest });

  function openProduct(it: CampaignItem, colorIdx = 0, sizeIdx = 0) {
    setActiveItem(it);
    setSelectedColorIdx(colorIdx);
    setSelectedSizeIdx(sizeIdx);
    setActivePhotoIdx(0);
    setModalQty(1);
    setJustAdded(false);
  }

  function selectColor(idx: number) {
    setSelectedColorIdx(idx);
    setActivePhotoIdx(0);
    setJustAdded(false);
  }

  function selectSize(idx: number) {
    setSelectedSizeIdx(idx);
    setJustAdded(false);
  }

  const parsedOptions = activeItem ? parseProductOptions(activeItem) : null;
  const currentColor = parsedOptions?.colors[selectedColorIdx];
  const currentSize = parsedOptions?.sizes[selectedSizeIdx];

  const resolvedVariantName = (() => {
    if (!parsedOptions) return "";
    if (parsedOptions.hasBoth) {
      const cName = currentColor?.name ?? "";
      const sName = currentSize ?? "";
      return cName && sName ? `${cName} / ${sName}` : cName || sName;
    }
    return currentColor?.name ?? "";
  })();

  const matchedConfig =
    parsedOptions?.configs.find((c) => c.name === resolvedVariantName) ??
    parsedOptions?.configs[selectedColorIdx];

  const modalPhotos = activeItem
    ? currentColor?.images?.length
      ? currentColor.images
      : matchedConfig?.images?.length
        ? matchedConfig.images
        : Array.isArray(activeItem.images) && activeItem.images.length
          ? activeItem.images
          : ["/images/hero-mobile.jpg"]
    : [];

  const modalPrice = activeItem
    ? currentColor?.price && currentColor.price > 0
      ? currentColor.price
      : matchedConfig?.price && matchedConfig.price > 0
        ? matchedConfig.price
        : activeItem.price
    : 0;

  function handleAddToCart() {
    if (!activeItem) return;
    const key = `${activeItem.id}::${resolvedVariantName}`;
    const existingIdx = cart.findIndex((c) => c.key === key);
    const next = [...cart];
    if (existingIdx >= 0) {
      next[existingIdx] = { ...next[existingIdx], qty: next[existingIdx].qty + modalQty };
    } else {
      next.push({
        key,
        itemId: activeItem.id,
        campaignId,
        campaignSlug: slug,
        title: activeItem.title,
        variant: resolvedVariantName,
        price: modalPrice,
        qty: modalQty,
        image: modalPhotos[0] ?? null,
        weightGrams: activeItem.weightGrams ?? 0,
      });
    }
    saveCart(next);
    setJustAdded(true);
  }

  function updateCartQty(key: string, delta: number) {
    const next = cart
      .map((c) => (c.key === key ? { ...c, qty: c.qty + delta } : c))
      .filter((c) => c.qty > 0);
    saveCart(next);
  }

  const totalUnits = cart.reduce((s, c) => s + c.qty, 0);
  const totalSum = cart.reduce((s, c) => s + c.qty * c.price, 0);

  return (
    <section id="catalog" className="mt-12">
      <h2 className="text-2xl">Товары закупки</h2>
      <p className="mt-1 text-sm text-muted">Нажмите на нужный товар, выберите цвет, размер и количество.</p>

      {groups.length > 1 && (
        <nav className="mt-4 flex gap-2 overflow-x-auto pb-1" aria-label="Разделы">
          {groups.map((g) => (
            <a
              key={g.section?.id ?? "none"}
              href={`#sec-${g.section?.id ?? "none"}`}
              className="badge badge-outline shrink-0 hover:border-olive"
            >
              {g.section?.name ?? "Другое"}
            </a>
          ))}
        </nav>
      )}

      {groups.map((g) => (
        <div key={g.section?.id ?? "none"} id={`sec-${g.section?.id ?? "none"}`} className="mt-6 scroll-mt-24">
          {groups.length > 1 && <h3 className="text-xl">{g.section?.name ?? "Другое"}</h3>}

          <div className="mt-3" style={grid3Style}>
            {g.items.map((it) => {
              const saving = it.retailPrice && it.retailPrice > it.price ? it.retailPrice - it.price : null;
              const savingPercent =
                saving && it.retailPrice ? Math.round((saving / it.retailPrice) * 100) : null;
              const opts = parseProductOptions(it);
              const imgs = Array.isArray(it.images) ? it.images : [];
              const inCartCount = cart.filter((c) => c.itemId === it.id).reduce((s, c) => s + c.qty, 0);
              const shortDesc = it.description ? it.description.replace(/\s+/g, " ").trim() : "";

              return (
                <article
                  key={it.id}
                  onClick={() => openProduct(it, 0, 0)}
                  className="card group relative flex min-w-0 cursor-pointer flex-col overflow-hidden transition hover:border-olive"
                >
                  {saving && (
                    <span
                      title={`Выгода от розницы: ${formatMoney(saving)}${savingPercent ? ` (−${savingPercent}%)` : ""}`}
                      className="absolute right-1.5 top-1.5 z-10 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold leading-tight text-white shadow-xs"
                    >
                      −{formatMoney(saving)}
                    </span>
                  )}

                  <div className="relative aspect-square overflow-hidden bg-beige sm:aspect-[4/3]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imgs[0] || "/images/hero-mobile.jpg"}
                      alt={it.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                    {imgs.length > 1 && (
                      <span className="absolute bottom-1.5 right-1.5 rounded-full bg-white/90 px-1.5 py-0.5 text-[10px] font-medium">
                        {imgs.length} фото
                      </span>
                    )}
                    {inCartCount > 0 && (
                      <span className="absolute left-1.5 top-1.5 rounded-full bg-olive px-2 py-0.5 text-[10px] font-semibold text-white">
                        {inCartCount} шт.
                      </span>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col p-2.5 sm:p-4">
                    <h3 className="line-clamp-2 text-xs font-medium leading-snug group-hover:text-olive sm:text-base">
                      {it.title}
                    </h3>
                    {shortDesc && (
                      <p className="mt-1 hidden truncate text-xs text-muted sm:block">
                        {shortDesc.slice(0, 85)}
                        {shortDesc.length > 85 ? "…" : ""}
                      </p>
                    )}

                    {opts.colors.length > 0 && (
                      <div
                        className="mt-2 hidden flex-wrap items-center gap-1.5 sm:flex"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="text-xs text-muted">{opts.colorLabel}:</span>
                        {opts.colors.map((cfg, idx) => (
                          <button
                            key={cfg.name + idx}
                            type="button"
                            onClick={() => openProduct(it, idx, 0)}
                            title={cfg.name}
                            className="inline-flex items-center gap-1 rounded-full border border-line bg-beige/50 px-2 py-0.5 text-xs hover:border-olive"
                          >
                            {cfg.colorHex && (
                              <span
                                className="h-2.5 w-2.5 rounded-full border border-black/20"
                                style={{ backgroundColor: cfg.colorHex }}
                              />
                            )}
                            <span>{cfg.name}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {opts.hasBoth && opts.sizes.length > 0 && (
                      <div
                        className="mt-1.5 hidden flex-wrap items-center gap-1 sm:flex"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="text-xs text-muted">{opts.sizeLabel}:</span>
                        {opts.sizes.map((sz, sIdx) => (
                          <button
                            key={sz + sIdx}
                            type="button"
                            onClick={() => openProduct(it, 0, sIdx)}
                            className="rounded border border-line bg-white px-1.5 py-0.5 text-[11px] hover:border-olive"
                          >
                            {sz}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="mt-2 flex flex-wrap items-baseline gap-1 sm:mt-3 sm:gap-2">
                      <span className="text-sm font-semibold sm:text-lg">{formatMoney(it.price)}</span>
                      {it.retailPrice && it.retailPrice > it.price && (
                        <span className="text-[11px] text-muted line-through sm:text-sm">
                          {formatMoney(it.retailPrice)}
                        </span>
                      )}
                    </div>

                    <div className="mt-auto pt-2.5 sm:pt-4">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openProduct(it, 0, 0);
                        }}
                        className="btn btn-outline !min-h-8 !px-2 text-xs w-full sm:!min-h-9 sm:!px-4 sm:text-sm"
                      >
                        Выбрать
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ))}

      {canJoin && cart.length > 0 && (
        <div className="card mt-8 border-2 border-olive p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
            <div>
              <h3 className="text-xl">Ваша корзина в этой закупке</h3>
              <p className="text-sm text-muted">
                Выбрано товаров: {totalUnits} шт. на сумму <strong className="text-ink">{formatMoney(totalSum)}</strong>
              </p>
            </div>
            <Link href="/checkout" className="btn btn-primary">
              Перейти к оформлению →
            </Link>
          </div>

          <ul className="mt-3 divide-y divide-line">
            {cart.map((entry) => (
              <li key={entry.key} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{entry.title}</p>
                  <p className="text-xs text-muted">
                    {entry.variant ? `${entry.variant} · ` : ""}
                    {formatMoney(entry.price)} за шт.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateCartQty(entry.key, -1)}
                    className="grid h-8 w-8 place-items-center rounded-full border border-line hover:border-ink"
                  >
                    −
                  </button>
                  <span className="w-7 text-center font-semibold">{entry.qty}</span>
                  <button
                    type="button"
                    onClick={() => updateCartQty(entry.key, 1)}
                    className="grid h-8 w-8 place-items-center rounded-full border border-line hover:border-ink"
                  >
                    +
                  </button>
                  <span className="ml-2 w-24 text-right font-semibold">{formatMoney(entry.price * entry.qty)}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {activeItem && parsedOptions && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setActiveItem(null)}
        >
          <div
            className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl md:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActiveItem(null)}
              aria-label="Закрыть"
              className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full border border-line bg-white text-lg hover:border-ink"
            >
              ✕
            </button>

            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-2">
                <div className="aspect-square overflow-hidden rounded-xl bg-beige">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={modalPhotos[activePhotoIdx] || modalPhotos[0]}
                    alt={activeItem.title}
                    className="h-full w-full object-cover"
                  />
                </div>
                {modalPhotos.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {modalPhotos.map((src, idx) => (
                      <button
                        key={src + idx}
                        type="button"
                        onClick={() => setActivePhotoIdx(idx)}
                        className={`h-14 w-14 shrink-0 overflow-hidden rounded-lg border-2 ${
                          idx === activePhotoIdx ? "border-olive" : "border-transparent opacity-70 hover:opacity-100"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={src} alt="" className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-col">
                <h3 className="pr-8 text-2xl font-medium leading-snug">{activeItem.title}</h3>

                <div className="mt-3 flex flex-wrap items-baseline gap-2">
                  <span className="text-2xl font-semibold">{formatMoney(modalPrice)}</span>
                  {activeItem.retailPrice && activeItem.retailPrice > modalPrice && (
                    <>
                      <span className="text-sm text-muted line-through">{formatMoney(activeItem.retailPrice)}</span>
                      <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">
                        Выгода {formatMoney(activeItem.retailPrice - modalPrice)}
                      </span>
                    </>
                  )}
                </div>

                {parsedOptions.colors.length > 0 && (
                  <div className="mt-4">
                    <p className="mb-2 text-sm font-medium">
                      {parsedOptions.colorLabel}: <span className="text-olive">{currentColor?.name}</span>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {parsedOptions.colors.map((cfg, idx) => {
                        const isSelected = idx === selectedColorIdx;
                        return (
                          <button
                            key={cfg.name + idx}
                            type="button"
                            onClick={() => selectColor(idx)}
                            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition ${
                              isSelected ? "border-olive bg-olive text-white" : "border-line bg-white hover:border-olive"
                            }`}
                          >
                            {cfg.colorHex && (
                              <span
                                className="h-3.5 w-3.5 rounded-full border border-white/60"
                                style={{ backgroundColor: cfg.colorHex }}
                              />
                            )}
                            <span>{cfg.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {parsedOptions.hasBoth && parsedOptions.sizes.length > 0 && (
                  <div className="mt-4">
                    <p className="mb-2 text-sm font-medium">
                      {parsedOptions.sizeLabel}: <span className="text-olive">{currentSize}</span>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {parsedOptions.sizes.map((sz, idx) => {
                        const isSelected = idx === selectedSizeIdx;
                        return (
                          <button
                            key={sz + idx}
                            type="button"
                            onClick={() => selectSize(idx)}
                            className={`rounded-lg border px-3.5 py-1.5 text-sm font-medium transition ${
                              isSelected ? "border-olive bg-olive text-white" : "border-line bg-white hover:border-olive"
                            }`}
                          >
                            {sz}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {activeItem.description && (
                  <div className="mt-4 whitespace-pre-line text-sm leading-relaxed text-muted">
                    {activeItem.description}
                  </div>
                )}

                {canJoin && (
                  <div className="mt-5 border-t border-line pt-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Количество (шт.):</span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setModalQty((q) => Math.max(1, q - 1));
                            setJustAdded(false);
                          }}
                          className="grid h-9 w-9 place-items-center rounded-full border border-line text-lg hover:border-ink"
                        >
                          −
                        </button>
                        <span className="w-8 text-center text-base font-semibold">{modalQty}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setModalQty((q) => q + 1);
                            setJustAdded(false);
                          }}
                          className="grid h-9 w-9 place-items-center rounded-full border border-line text-lg hover:border-ink"
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <p className="mt-2 text-right text-sm text-muted">
                      Итого: <strong className="text-ink">{formatMoney(modalPrice * modalQty)}</strong>
                    </p>
                  </div>
                )}

                <div className="mt-auto space-y-2 pt-5">
                  {canJoin ? (
                    <>
                      <button type="button" onClick={handleAddToCart} className="btn btn-primary w-full">
                        {justAdded ? "✓ Добавлено в корзину" : "В корзину"}
                      </button>
                      {cart.length > 0 && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveItem(null)}
                            className="btn btn-outline btn-sm flex-1"
                          >
                            Продолжить выбор
                          </button>
                          <Link href="/checkout" className="btn btn-outline btn-sm flex-1">
                            Оформить заказ ({totalUnits})
                          </Link>
                        </div>
                      )}
                    </>
                  ) : (
                    <span className="btn btn-outline btn-disabled w-full">Сбор недоступен</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
