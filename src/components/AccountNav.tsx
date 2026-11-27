"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/account", label: "Обзор" },
  { href: "/account/orders", label: "Заказы" },
  { href: "/favorites", label: "Избранное" },
  { href: "/account/refunds", label: "Возвраты" },
  { href: "/account/addresses", label: "Адреса" },
  { href: "/account/profile", label: "Профиль" },
  { href: "/account/support", label: "Поддержка" },
];

export default function AccountNav() {
  const path = usePathname();
  return (
    <nav className="-mx-4 mb-8 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0" aria-label="Личный кабинет">
      {tabs.map((t) => {
        const active = t.href === "/account" ? path === "/account" : path.startsWith(t.href);
        return (
          <Link key={t.href} href={t.href} className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium ${active ? "border-olive bg-olive text-white" : "border-line bg-white hover:border-olive"}`}>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
