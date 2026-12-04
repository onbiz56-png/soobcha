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
  const [selectedColorIdx, setSelectedColorIdx] = useState<number>(0);
  const [selectedSizeIdx, setSelectedSizeIdx] = useState<number>(0);
  const [activePhotoIdx, setActivePhotoIdx] = useState<number>(0);
  const [modalQty, setModalQty] = useState<number>(1);
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [justAdded, set
