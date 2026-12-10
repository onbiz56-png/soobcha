"use client";

import { useTransition } from "react";
import { resetShopToSingleCampaignAction } from "@/app/actions/admin";

export default function ResetShopButton() {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (!window.confirm("Сохранить ТОЛЬКО товары, удалить ВСЕ закупки и заказы и создать одну общую закупку?\n\nЗаказы и история будут удалены безвозвратно. Товары (названия, цены, фото, варианты, вес) сохранятся.")) return;
        const fd = new FormData();
        fd.set("confirm", "DELETE_ALL");
        startTransition(async () => {
          const res = await resetShopToSingleCampaignAction(fd);
          if (res?.error) window.alert(res.error);
          else if (res?.ok) window.alert(res.ok);
          window.location.reload();
        });
      }}
      className="btn border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 disabled:opacity-50"
    >
      {pending ? "Сбрасываю…" : "Сохранить только товары, удалить остальное"}
    </button>
  );
}
