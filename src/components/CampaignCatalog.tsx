"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { CampaignItem, CampaignSection, VariantConfig } from "@/db/schema";
import { formatMoney } from "@/lib/format";

export type CartEntry = {
  key: string;
  itemId: number;
  title: string;
  variant: string;
  price: number;
  qty: number;
  image: string | null;
};

const grid3Style = {
  display: "grid",
  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
  gap: "0.65rem",
};

function getConfigs(it: CampaignItem): VariantConfig[] {
  if (Array.isArray(it.variantConfigs) && it.variantConfigs.length) return it.variantConfigs;
  if (Array.isArray(it.variants) && it.variants.length) return it.variants.map((name) => ({ name, images: [] }));
  return [];
}

export default function CampaignCatalog({
  slug,
  items,
  sections,
  canJoin,
}: {
  slug: string;
  items: CampaignItem[];
  sections: CampaignSection[];
  canJoin: boolean;
}) {
  const [activeItem, setActiveItem] = useState<CampaignItem | null>(null);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState<number>(0);
  const [activePhotoIdx, setActivePhotoIdx] = useState<number>(0);
  const [modalQty, setModalQty] = useState<number>(1);
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [justAdded, setJustAdded] = useState(false);

  const storageKey = `soobcha_cart_${slug}`;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setCart(parsed);
      }
    } catch {
      // игнорируем
    }
  }, [storageKey]);

  function saveCart(next: CartEntry[]) {
    setCart(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // игнорируем
    }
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

  function openProduct(it: CampaignItem, variantIdx = 0) {
    setActiveItem(it);
    setSelectedVariantIdx(variantIdx);
    setActivePhotoIdx(0);
    setModalQty(1);
    setJustAdded(false);
  }

  function selectVariant(idx: number) {
    setSelectedVariantIdx(idx);
    setActivePhotoIdx(0);
    setJustAdded(false);
  }

  const modalConfigs = activeItem ? getConfigs(activeItem) : [];
  const currentConfig = modalConfigs[selectedVariantIdx];
  const modalPhotos = activeItem
    ? currentConfig?.images?.length
      ? currentConfig.images
      : Array.isArray(activeItem.images) && activeItem.images.length
        ? activeItem.images
        : ["/images/hero-mobile.jpg"]
    : [];
  const modalPrice = activeItem
    ? currentConfig?.price && currentConfig.price > 0
      ? currentConfig.price
      : activeItem.price
    : 0;

  function handleAddToCart() {
    if (!activeItem) return;
    const variantName = currentConfig?.name ?? "";
    const key = `${activeItem.id}::${variantName}`;
    const existingIdx = cart.findIndex((c) => c.key === key);
    const next = [...cart];
    if (existingIdx >= 0) {
      next[existingIdx] = { ...next[existingIdx], qty: next[existingIdx].qty + modalQty };
    } else {
      next.push({
        key,
        itemId: activeItem.id,
        title: activeItem.title,
        variant: variantName,
        price: modalPrice,
        qty: modalQty,
        image: modalPhotos[0] ?? null,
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
      <p className="mt-1 text-sm text-muted">Нажмите на нужный товар, выберите количество и добавьте в корзину.</p>

      {groups.length > 1 && (
        <nav className="mt-4 flex gap-2 overflow-x-auto pb-1" aria-label="Разделы">
          {groups.map((g) => (
            <a key={g.section?.id ?? "none"} href={`#sec-${g.section?.id ?? "none"}`} className="badge badge-outline shrink-0 hover:border-olive">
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
              const configs = getConfigs(it);
              const imgs = Array.isArray(it.images) ? it.images : [];
              const inCartCount = cart.filter((c) => c.itemId === it.id).reduce((s, c) => s + c.qty, 0);

              return (
                <article
                  key={it.id}
                  onClick={() => openProduct(it, 0)}
                  className="card group flex min-w-0 cursor-pointer flex-col overflow-hidden transition hover:border-olive"
                >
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
                    <h3 className="line-clamp-2 text-xs font-medium leading-snug group-hover:text-olive sm:text-base">{it.title}</h3>
                    {it.description && <p className="mt-1 hidden line-clamp-2 text-sm text-muted sm:block">{it.description}</p>}

                    {configs.length > 0 && (
                      <div className="mt-2 hidden flex-wrap items-center gap-1.5 sm:flex" onClick={(e) => e.stopPropagation()}>
                        <span className="text-xs text-muted">{it.variantLabel || "Вариант"}:</span>
                        {configs.map((cfg, idx) => (
                          <button
                            key={cfg.name + idx}
                            type="button"
                            onClick={() => openProduct(it, idx)}
                            title={cfg.name}
                            className="inline-flex items-center gap-1 rounded-full border border-line bg-beige/50 px-2 py-0.5 text-xs hover:border-olive"
                          >
                            {cfg.colorHex && (
                              <span className="h-2.5 w-2.5 rounded-full border border-black/20" style={{ backgroundColor: cfg.colorHex }} />
                            )}
                            <span>{cfg.name}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="mt-2 flex flex-wrap items-baseline gap-1 sm:mt-3 sm:gap-2">
                      <span className="text-sm font-semibold sm:text-lg">{formatMoney(it.price)}</span>
                      {it.retailPrice && it.retailPrice > it.price && (
                        <span className="text-[11px] text-muted line-through sm:text-sm">{formatMoney(it.retailPrice)}</span>
                      )}
                      {saving && <span className="badge hidden sm:inline-flex">−{formatMoney(saving)}</span>}
                    </div>

                    <div className="mt-auto pt-2.5 sm:pt-4">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openProduct(it, 0);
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
            <Link href={`/checkout/${slug}`} className="btn btn-primary">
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

      {activeItem && (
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
                    <span className="text-sm text-muted line-through">{formatMoney(activeItem.retailPrice)}</span>
                  )}
                </div>

                {modalConfigs.length > 0 && (
                  <div className="mt-4">
                    <p className="mb-2 text-sm font-medium">
                      {activeItem.variantLabel || "Вариант"}: <span className="text-olive">{currentConfig?.name}</span>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {modalConfigs.map((cfg, idx) => {
                        const isSelected = idx === selectedVariantIdx;
                        return (
                          <button
                            key={cfg.name + idx}
                            type="button"
                            onClick={() => selectVariant(idx)}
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

                {activeItem.description && (
                  <div className="mt-4 whitespace-pre-line text-sm leading-relaxed text-muted">{activeItem.description}</div>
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
                          <button type="button" onClick={() => setActiveItem(null)} className="btn btn-outline btn-sm flex-1">
                            Продолжить выбор
                          </button>
                          <Link href={`/checkout/${slug}`} className="btn btn-outline btn-sm flex-1">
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
