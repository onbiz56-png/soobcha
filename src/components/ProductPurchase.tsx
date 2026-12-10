"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { CampaignItem, VariantConfig } from "@/db/schema";
import { formatMoney } from "@/lib/format";
import { addToGlobalCart } from "@/lib/cart";

type ColorOption = { name: string; colorHex?: string; images: string[]; price?: number | null };

function getConfigs(it: CampaignItem): VariantConfig[] {
  if (Array.isArray(it.variantConfigs) && it.variantConfigs.length) return it.variantConfigs;
  if (Array.isArray(it.variants) && it.variants.length) return it.variants.map((name) => ({ name, images: [] }));
  return [];
}

function parseOptions(it: CampaignItem) {
  const configs = getConfigs(it);
  const parts = (it.variantLabel || "Вариант").split("/").map((s) => s.trim());
  const colorLabel = parts[0] || "Цвет";
  const sizeLabel = parts[1] || "Размер";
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
        if (cName && !colorMap.has(cName)) colorMap.set(cName, { name: cName, colorHex: cfg.colorHex, images: cfg.images ?? [], price: cfg.price });
      }
    }
    return { hasBoth: true, colorLabel, sizeLabel, colors: Array.from(colorMap.values()), sizes: Array.from(sizeSet), configs };
  }
  return {
    hasBoth: false,
    colorLabel,
    sizeLabel,
    colors: configs.map((c) => ({ name: c.name, colorHex: c.colorHex, images: c.images ?? [], price: c.price })),
    sizes: [] as string[],
    configs,
  };
}

export default function ProductPurchase({
  item,
  campaignId,
  campaignSlug,
  canBuy,
  onPhotosChange,
}: {
  item: CampaignItem;
  campaignId: number;
  campaignSlug: string;
  canBuy: boolean;
  onPhotosChange?: (photos: string[]) => void;
}) {
  const router = useRouter();
  const opts = useMemo(() => parseOptions(item), [item]);
  const [colorIdx, setColorIdx] = useState(0);
  const [sizeIdx, setSizeIdx] = useState(0);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  const currentColor = opts.colors[colorIdx];
  const currentSize = opts.sizes[sizeIdx];
  const variantName = opts.hasBoth
    ? currentColor?.name && currentSize
      ? `${currentColor.name} / ${currentSize}`
      : currentColor?.name ?? ""
    : currentColor?.name ?? "";

  const matched = opts.configs.find((c) => c.name === variantName) ?? opts.configs[colorIdx];
  const price =
    currentColor?.price && currentColor.price > 0 ? currentColor.price : matched?.price && matched.price > 0 ? matched.price : item.price;

  const photos = currentColor?.images?.length
    ? currentColor.images
    : matched?.images?.length
      ? matched.images
      : Array.isArray(item.images) && item.images.length
        ? item.images
        : ["/images/hero-mobile.jpg"];

  const cover = photos[0] ?? null;

  const doAdd = (goCheckout = false) => {
    addToGlobalCart({
      itemId: item.id,
      campaignId,
      campaignSlug,
      title: item.title,
      variant: variantName,
      price,
      qty,
      image: cover,
      weightGrams: item.weightGrams ?? 0,
    });
    if (goCheckout) {
      router.push("/checkout");
    } else {
      setAdded(true);
      setTimeout(() => setAdded(false), 1600);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="text-3xl font-bold">{formatMoney(price)}</span>
        {item.retailPrice && item.retailPrice > price && (
          <>
            <span className="text-base text-muted line-through">{formatMoney(item.retailPrice)}</span>
            <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">
              Выгода {formatMoney(item.retailPrice - price)}
            </span>
          </>
        )}
      </div>
      <p className="mt-1 text-xs text-muted">Цена уже включает комиссию организатора. Деньги списываются только после стопа.</p>

      {opts.colors.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 text-sm font-medium">
            {opts.colorLabel}: <span className="text-olive">{currentColor?.name}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {opts.colors.map((cfg, idx) => (
              <button
                key={cfg.name + idx}
                type="button"
                onClick={() => {
                  setColorIdx(idx);
                  onPhotosChange?.(cfg.images?.length ? cfg.images : photos);
                }}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${idx === colorIdx ? "border-olive bg-olive text-white" : "border-line bg-white hover:border-olive"}`}
              >
                {cfg.colorHex && <span className="h-3.5 w-3.5 rounded-full border border-white/60" style={{ backgroundColor: cfg.colorHex }} />}
                <span>{cfg.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {opts.hasBoth && opts.sizes.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 text-sm font-medium">
            {opts.sizeLabel}: <span className="text-olive">{currentSize}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {opts.sizes.map((sz, idx) => (
              <button
                key={sz + idx}
                type="button"
                onClick={() => setSizeIdx(idx)}
                className={`rounded-lg border px-3.5 py-1.5 text-sm font-medium ${idx === sizeIdx ? "border-olive bg-olive text-white" : "border-line bg-white hover:border-olive"}`}
              >
                {sz}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-5 flex items-center gap-3">
        <span className="text-sm font-medium">Количество:</span>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} className="grid h-10 w-10 place-items-center rounded-full border border-line text-lg hover:border-ink">
            −
          </button>
          <span className="w-8 text-center font-bold">{qty}</span>
          <button type="button" onClick={() => setQty((q) => Math.min(99, q + 1))} className="grid h-10 w-10 place-items-center rounded-full border border-line text-lg hover:border-ink">
            +
          </button>
        </div>
        <span className="ml-auto text-sm text-muted">
          Итого: <strong className="text-ink">{formatMoney(price * qty)}</strong>
        </span>
      </div>

      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        <button type="button" disabled={!canBuy} onClick={() => doAdd(false)} className="btn btn-primary">
          {added ? "✓ В корзине" : "В корзину"}
        </button>
        <button type="button" disabled={!canBuy} onClick={() => doAdd(true)} className="btn btn-outline">
          Купить сейчас
        </button>
      </div>
      {!canBuy && <p className="mt-2 text-sm text-muted">Сбор по этой закупке пока недоступен.</p>}
    </div>
  );
}
