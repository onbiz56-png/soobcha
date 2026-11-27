import type { Metadata } from "next";
import type { ReactNode } from "react";
import { requireUser } from "@/lib/auth";
import AccountNav from "@/components/AccountNav";

export const metadata: Metadata = { title: "Личный кабинет", robots: { index: false } };

export default async function AccountLayout({ children }: { children: ReactNode }) {
  await requireUser("/account");
  return (
    <div className="container-x pt-8">
      <AccountNav />
      {children}
    </div>
  );
}
