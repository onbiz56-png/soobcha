import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { count, eq, and, isNull } from "drizzle-orm";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { getUser } from "@/lib/auth";
import { syncCampaigns } from "@/lib/campaigns";
import { ensureSeed } from "@/lib/seed";
import BottomNav from "@/components/BottomNav";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import PwaRegister from "@/components/PwaRegister";
import ShopAnnouncement from "@/components/ShopAnnouncement";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "Сообща — совместные закупки", template: "%s — Сообща" },
  description:
    "Совместные закупки постельного белья, посуды, конструкторов, детской обуви и товаров для рукоделия. Покупать вместе — выгоднее.",
  applicationName: "Сообща",
  openGraph: { type: "website", locale: "ru_RU", siteName: "Сообща" },
};

export const viewport: Viewport = {
  themeColor: "#73765D",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  await ensureSeed();
  await syncCampaigns();
  const user = await getUser();
  let unread = 0;
  if (user) {
    const [r] = await db
      .select({ n: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt)));
    unread = r.n;
  }
  return (
    <html lang="ru">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Manrope:wght@500;600;700;800&display=swap&subset=cyrillic"
        />
      </head>
      <body>
        <ShopAnnouncement />
        <Header user={user} unread={unread} />
        <main className="min-h-[60vh]">{children}</main>
        <Footer />
        <BottomNav />
        <PwaRegister />
      </body>
    </html>
  );
}
