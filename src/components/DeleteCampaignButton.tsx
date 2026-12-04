"use client";

import { useTransition } from "react";
import { deleteCampaignAction } from "@/app/actions/admin";

export default function DeleteCampaignButton({
  campaignId,
  title,
  redirectTo = "/admin/campaigns",
  compact = false,
}: {
  campaignId: number;
  title: string;
  redirectTo?: string;
  compact?: boolean;
}) {
  const [pending, startTransition] = useTransition();

  const handleDelete = () => {
    const confirmed = window.confirm(
      `Вы уверены, что хотите безвозвратно удалить закупку «${title}»?\n\nВсе связанные товары в закупке, разделы и заказы будут удалены без возможности восстановления.`
    );
    if (!confirmed) return;

    const fd = new FormData();
    fd.set("id", String(campaignId));
    if (redirectTo) fd.set("redirectTo", redirectTo);

    startTransition(async () => {
      await deleteCampaignAction(fd);
    });
  };

  return (
    <button
      type="button"
      onClick={handleDelete}
      disabled={pending}
      className={
        compact
          ? "btn btn-sm border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 disabled:opacity-50"
          : "btn border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 disabled:opacity-50"
      }
    >
      {pending ? "Удаление..." : "Удалить закупку"}
    </button>
  );
}
