"use client";

import { useState } from "react";
import Link from "next/link";
import type { CampaignItem, CampaignSection, VariantConfig } from "@/db/schema";
import { formatMoney } from "@/lib/format";

function getConfigs(it: CampaignItem): VariantConfig[] {
  if (it.variantConfigs?.length) return it.variantConfigs;
  if (it.variants?.length) return it.variants.map((name) => ({ name, images: [] }));
  return [];
}

/** Каталог товаров одной закупки: по 3 в ряд + открытие строго выбранного товара */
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

  if (!items.length) return null;

  // Группировка по разделам прямо на клиенте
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
  }

  function selectVariant(idx: number) {
    setSelectedVariantIdx(idx);
    setActivePhotoIdx(0);
  }

  // Вычисляем фото и цену для открытого в окне товара с учётом выбранного цвета
  const modalConfigs = activeItem ? getConfigs(activeItem) : [];
  const currentConfig = modalConfigs[selectedVariantIdx];
  const modalPhotos = activeItem
    ? currentConfig?.images?.length
      ? currentConfig.images
      : activeItem.images.length
        ? activeItem.images
        : ["/images/hero-mobile.jpg"]
    : [];
  const modalPrice = activeItem
    ? currentConfig?.price && currentConfig.price > 0
      ? currentConfig.price
      : activeItem.price
    : 0;

  return (
    <section id="catalog" className="mt-12">
      <h2 className="text-2xl">Товары закупки</h2>
      <p className="mt-1 text-sm text-muted">Нажмите на карточку товара, чтобы посмотреть все фото, выбрать цвет и оформить заказ.</p>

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

          {/* П. 2: Отображаем строго по 3 товара в строке */}
          <div className="mt-3 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {g.items.map((it) => {
              const saving = it.retailPrice && it.retailPrice > it.price ? it.retailPrice - it.price : null;
              const configs = getConfigs(it);
              return (
                <article
                  key={it.id}
                  onClick={() => openProduct(it, 0)}
                  className="card group flex cursor-pointer flex-col overflow-hidden transition hover:border-olive"
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-beige">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={it.images[0] || "/images/hero-mobile.jpg"}
                      alt={it.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                    {it.images.length > 1 && (
                      <span className="absolute bottom-2 right-2 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-medium">
                        {it.images.length} фото
                      </span>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <h3 className="text-base font-medium leading-snug group-hover:text-olive">{it.title}</h3>
                    {it.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{it.description}</p>}

                    {/* Кружочки цветов прямо на карточке */}
                    {configs.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <span className="text-xs text-muted">{it.variantLabel}:</span>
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

                    <div className="mt-3 flex flex-wrap items-baseline gap-2">
                      <span className="text-lg font-semibold">{formatMoney(it.price)}</span>
                      {it.retailPrice && it.retailPrice > it.price && (
                        <span className="text-sm text-muted line-through">{formatMoney(it.retailPrice)}</span>
                      )}
                      {saving && <span className="badge">−{formatMoney(saving)}</span>}
                    </div>

                    <div className="mt-auto pt-4">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openProduct(it, 0);
                        }}
                        className="btn btn-outline btn-sm w-full"
                      >
                        Открыть товар
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ))}

      {/* Окно одного выбранного товара (чтобы не листать все товары) */}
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
              {/* Галерея выбранного товара / выбранного цвета */}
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

              {/* Описание, выбор цвета и кнопка заказа */}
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
                      {activeItem.variantLabel}: <span className="text-olive">{currentConfig?.name}</span>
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
                  <div className="mt-4 text-sm leading-relaxed text-muted whitespace-pre-line">{activeItem.description}</div>
                )}

                <div className="mt-auto pt-6">
                  {canJoin ? (
                    <Link
                      href={`/checkout/${slug}?item=${activeItem.id}${modalConfigs.length ? `&variant=${selectedVariantIdx}` : ""}`}
                      className="btn btn-primary w-full"
                    >
                      Выбрать и перейти к заказу
                    </Link>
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
