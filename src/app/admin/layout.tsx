import type { Metadata } from "next";
import type { ReactNode } from "react";
import { requireStaff } from "@/lib/auth";
import AdminNav from "@/components/AdminNav";

export const metadata: Metadata = { title: "Админ-панель", robots: { index: false } };

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireStaff();
  return (
    <div className="container-x pt-8">
      <p className="mb-2 text-xs uppercase tracking-wider text-muted">{user.role === "admin" ? "Администратор" : "Организатор"}</p>
      <AdminNav isAdmin={user.role === "admin"} />
      {children}
    </div>
  );
}
