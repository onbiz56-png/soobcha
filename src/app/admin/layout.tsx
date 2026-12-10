import type { Metadata } from "next";
import type { ReactNode } from "react";
import { requireStaff } from "@/lib/auth";
import AdminNav from "@/components/AdminNav";

export const metadata: Metadata = { title: "Админ-панель", robots: { index: false } };

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireStaff();
  return (
    <div className="relative z-0 container-x pt-8">
      {/* В админке фон спокойнее: убираем аврора-свечение, чтобы не отвлекало от работы */}
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 bg-[#f6f6f8]" />
      <p className="mb-2 text-xs uppercase tracking-wider text-muted">{user.role === "admin" ? "Администратор" : "Организатор"}</p>
      <AdminNav isAdmin={user.role === "admin"} />
      <div className="admin-scope">{children}</div>
    </div>
  );
}
