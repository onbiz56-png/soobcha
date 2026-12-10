"use client";

import { useState } from "react";
import { addToGlobalCart } from "@/lib/cart";

export default function AddToCartButton({
  itemId,
  campaignId,
  campaignSlug,
  title,
  variant,
  price,
  image,
  weightGrams,
  qty = 1,
  className = "btn btn-primary w-full",
}: {
  itemId: number;
  campaignId: number;
  campaignSlug: string;
  title: string;
  variant: string;
  price: number;
  image: string | null;
  weightGrams: number;
  qty?: number;
  className?: string;
}) {
  const [added, setAdded] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        addToGlobalCart({ itemId, campaignId, campaignSlug, title, variant, price, qty, image, weightGrams });
        setAdded(true);
        setTimeout(() => setAdded(false), 1600);
      }}
    >
      {added ? "✓ В корзине" : "В корзину"}
    </button>
  );
}
