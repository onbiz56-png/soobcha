"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CART_EVENT, cartCount, loadGlobalCart } from "@/lib/cart";

export default function CartBadge() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const sync = () => setCount(cartCount(loadGlobalCart()));
    sync();
    window.addEventListener(CART_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CART_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return (
    <Link href="/cart" aria-label="Корзина" className="relative grid h-10 w-10 place-items-center rounded-full hover:bg-beige">
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
        <path d="M3 3h2l2.4 12.4A2 2 0 009.4 17h8.9a2 2 0 002-1.6L21 7H6" />
        <circle cx="10" cy="21" r="1" />
        <circle cx="18" cy="21" r="1" />
      </svg>
      {count > 0 && (
        <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-olive px-1 text-[11px] font-bold text-white">
          {count}
        </span>
      )}
    </Link>
  );
}
