import Link from "next/link";
import type { CampaignView } from "@/lib/campaigns";
import { CAMPAIGN_STATUSES, type CampaignStatus } from "@/lib/constants";
import { plural } from "@/lib/format";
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
  const label = v.canJoin ? (v.goalReached ? "Присоединиться" : "Участвовать") : "Подробнее";
  const cover = Array.isArray(c.images) && c.images[0] ? c.images[0] : "/images/hero-mobile.jpg";
  const startsAt = c.startsAt instanceof Date ? c.startsAt : new Date(c.startsAt);
  const endsAt = c.endsAt instanceof Date ? c.endsAt : new Date(c.endsAt);

  return (
    <article className="card group relative flex flex-row overflow-hidden transition hover:border-olive">
      <Link
        href={`/campaigns/${c.slug}`}
        className="relative w-32 shrink-0 overflow-hidden bg-beige sm:w-48 md:w-56"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={cover}
          alt={v.displayTitle}
          loading="lazy"
          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
        />
        <span className="badge absolute left-2 top-2 bg-white/95 !px-2 !py-0.5 !text-[10px] sm:!text-xs">
          {v.pendingDecision ? "Сбор завершён" : CAMPAIGN_STATUSES[c.status as CampaignStatus]}
        </span>
      </Link>

      <div className="flex min-w-0 flex-1 flex-col justify-between p-3 sm:p-4">
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              {v.category && (
                <p className="truncate text-[10px] uppercase tracking-wider text-muted sm:text-xs">
                  {v.category.name}
                </p>
              )}
              <h3 className="mt-0.5 line-clamp-2 text-base font-medium leading-snug group-hover:text-olive sm:text-lg">
                <Link href={`/campaigns/${c.slug}`}>{v.displayTitle}</Link>
              </h3>
            </div>
            <div className="shrink-0">
              <FavoriteButton campaignId={c.id} initial={!!isFav} loggedIn={!!loggedIn} />
            </div>
          </div>

          {c.shortDescription && (
            <p className="mt-1 line-clamp-2 whitespace-pre-line text-xs text-muted sm:text-sm">
              {c.shortDescription}
            </p>
          )}

          {v.items.count > 0 && (
            <p className="mt-1.5 text-xs text-muted">
              {v.items.count} {plural(v.items.count, "товар", "товара", "товаров")} в каталоге
            </p>
          )}
        </div>

        <div className="mt-3 space-y-2">
          {!scheduled && (
            <div className="space-y-1">
              <ProgressBar percent={v.percent} reached={v.goalReached} />
              <p className="text-xs font-medium sm:text-sm">{v.progressText}</p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <p className="text-[11px] text-muted sm:text-xs">
              {scheduled ? (
                <>
                  Старт:{" "}
                  {startsAt.toLocaleDateString("ru-RU", {
                    day: "numeric",
                    month: "long",
                    timeZone: "Europe/Moscow",
                  })}
                </>
              ) : v.msLeft > 0 && ["open", "goal_reached"].includes(c.status) ? (
                <>
                  До конца: <Countdown endsAt={endsAt.toISOString()} serverNow={serverNow} />
                </>
              ) : (
                "Сбор завершён"
              )}
            </p>

            <Link
              href={`/campaigns/${c.slug}`}
              className={`btn btn-sm !min-h-8 !px-3.5 text-xs sm:!min-h-9 sm:!px-4 sm:text-sm ${
                v.canJoin ? "btn-primary" : "btn-outline"
              }`}
            >
              {label}
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
