"use client";

import { useTransition } from "react";
import { changeCampaignStatusAction } from "@/app/actions/admin";
import { CAMPAIGN_STATUSES, type CampaignStatus } from "@/lib/constants";

export default function CampaignStatusSelect({
  campaignId,
  status,
}: {
  campaignId: number;
  status: string;
}) {
  const [isPending, startTransition] = useTransition();

  function handleChange(nextStatus: string) {
    const fd = new FormData();
    fd.append("id", String(campaignId));
    fd.append("status", nextStatus);
    startTransition(async () => {
      await changeCampaignStatusAction(fd);
    });
  }

  return (
    <select
      aria-label="Статус закупки"
      defaultValue={status}
      disabled={isPending}
      onChange={(e) => handleChange(e.target.value)}
      className="input !min-h-8 !w-auto !py-1 !pl-2.5 !pr-7 text-xs font-medium disabled:opacity-50"
    >
      {Object.entries(CAMPAIGN_STATUSES).map(([k, label]) => (
        <option key={k} value={k}>
          {label}
        </option>
      ))}
    </select>
  );
}
