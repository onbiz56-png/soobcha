"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/admin", label: "Обзор", admin: false },
  { href: "/admin/campaigns", label: "Закупки", admin: false },
  { href: "/admin/products", label: "Товары (склад)", admin: true },
  { href: "/admin/orders", label: "Заказы", admin: false },
  { href: "/admin/categories", label: "Категории", admin: true },
  { href: "/admin/terms", label: "Условия", admin: true },
  { href: "/admin/shop", label: "Магазин", admin: true },
  { href: "/admin/brands", label: "Бренды", admin: true },
  { href: "/admin/banners", label: "Баннеры", admin: true },
  { href: "/admin/users", label: "Пользователи", admin: true },
  { href: "/admin/notifications", label: "Рассылки", admin: true },
  { href: "/admin/support", label: "Поддержка", admin: true },
  { href: "/admin/logs", label: "Журнал", admin: true },
];

export default function AdminNav({ isAdmin }: { isAdmin: boolean }) {
  const path = usePathname();
  return (
    <nav className="-mx-4 mb-8 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0" aria-label="Админ-панель">
      {tabs
        .filter((t) => isAdmin || !t.admin)
        .map((t) => {
          const active = t.href === "/admin" ? path === "/admin" : path.startsWith(t.href);
          return (
            <Link key={t.href} href={t.href} className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium ${active ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink"}`}>
              {t.label}
            </Link>
          );
        })}
    </nav>
  );
}
