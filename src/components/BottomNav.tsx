"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/", label: "Главная", d: "M4 11l8-7 8 7v9H4z" },
  { href: "/catalog", label: "Каталог", d: "M4 5h16v14H4zM4 10h16M9 5v14" },
  { href: "/cart", label: "Корзина", d: "M3 3h2l2.4 12.4A2 2 0 009.4 17h8.9a2 2 0 002-1.6L21 7H6" },
  { href: "/favorites", label: "Избранное", d: "M12 21s-7.500-4.600-9.500-9.200C1 8.300 3 5 6.300 5c2 0 3.600 1.100 5.700 3.300C14.100 6.100 15.700 5 17.700 5 21 5 23 8.300 21.500 11.800 19.500 16.400 12 21 12 21z" },
  { href: "/account/orders", label: "Заказы", d: "M5 7h14l-1 12H6L5 7zM9 7a3 3 0 016 0" },
  { href: "/account", label: "Профиль", d: "M12 4a4 4 0 100 8 4 4 0 000-8zM4 21c1-4 4-6 8-6s7 2 8 6" },
];

export default function BottomNav() {
  const path = usePathname();
  if (path.startsWith("/admin")) return null;
  const active = (href: string) =>
    href === "/"
      ? path === "/"
      : href === "/account"
        ? path === "/account" || path.startsWith("/account/profile") || path.startsWith("/account/addresses") || path.startsWith("/account/support")
        : path.startsWith(href);
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white md:hidden" aria-label="Основное меню">
      <ul className="grid grid-cols-6">
        {items.map((i) => (
          <li key={i.href}>
            <Link href={i.href} className={`flex h-[60px] flex-col items-center justify-center gap-1 text-[11px] font-medium ${active(i.href) ? "text-olive" : "text-muted"}`}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
                <path d={i.d} />
              </svg>
              {i.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
