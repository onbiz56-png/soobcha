import Link from "next/link";
import type { CampaignView } from "@/lib/campaigns";
import { CAMPAIGN_STATUSES, type CampaignStatus } from "@/lib/constants";
import { plural, priceFrom } from "@/lib/format";
import Countdown from "./Countdown";
import FavoriteButton from "./FavoriteButton";
import ProgressBar from "./ProgressBar";

export default function CampaignCard({
  v,
  serverNow,
  isFav,
  loggedIn,
}: {
  v: CampaignView;
  serverNow: string;
  isFav?: boolean;
  loggedIn?: boolean;
}) {
  const { c } = v;
  const scheduled = c.status === "scheduled";
  const label = v.canJoin ? (v.goalReached ? "Цель набрана — присоединиться" : "Участвовать") : "Подробнее";
  return (
    <article className="card group relative flex flex-col overflow-hidden">
      <Link href={`/campaigns/${c.slug}`} className="relative block aspect-[4/3] overflow-hidden bg-beige">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={c.images[0] || "/images/hero-mobile.jpg"}
          alt={v.displayTitle}
          loading="lazy"
          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
        />
        <span className="badge absolute left-3 top-3 bg-white/95">
          {v.pendingDecision ? "Сбор завершён" : CAMPAIGN_STATUSES[c.status as CampaignStatus]}
        </span>
      </Link>
      <div className="absolute right-3 top-3">
        <FavoriteButton campaignId={c.id} initial={!!isFav} loggedIn={!!loggedIn} />
      </div>
      <div className="flex flex-1 flex-col p-4">
        {v.category && <p className="text-xs uppercase tracking-wider text-muted">{v.category.name}</p>}
        <h3 className="mt-1 text-lg leading-snug">
          <Link href={`/campaigns/${c.slug}`}>{v.displayTitle}</Link>
        </h3>
        <p className="mt-1 line-clamp-2 whitespace-pre-line text-sm text-muted">{c.shortDescription}</p>
        <div className="mt-3 flex flex-wrap items-baseline gap-x-2">
          {v.items.count > 0 && <span className="text-xl font-semibold">{priceFrom(v.items.min, v.items.max)}</span>}
          {v.items.count > 1 && (
            <span className="text-sm text-muted">
              {v.items.count} {plural(v.items.count, "товар", "товара", "товаров")} в каталоге
            </span>
          )}
        </div>
        {!scheduled && (
          <div className="mt-4 space-y-2">
            <ProgressBar percent={v.percent} reached={v.goalReached} />
            <p className="text-sm font-medium">{v.progressText}</p>
            <p className="text-xs text-muted">{v.remainingText}</p>
          </div>
        )}
        <p className="mt-2 text-xs text-muted">
          {scheduled ? (
            <>Старт: {c.startsAt.toLocaleDateString("ru-RU", { day: "numeric", month: "long", timeZone: "Europe/Moscow" })}</>
          ) : v.msLeft > 0 && ["open", "goal_reached"].includes(c.status) ? (
            <>
              До окончания сбора: <Countdown endsAt={c.endsAt.toISOString()} serverNow={serverNow} />
            </>
          ) : (
            "Сбор завершён"
          )}
        </p>
        <div className="mt-auto pt-4">
          <Link href={`/campaigns/${c.slug}`} className={`btn w-full ${v.canJoin ? "btn-primary" : "btn-outline"}`}>
            {label}
          </Link>
        </div>
      </div>
    </article>
  );
}
