import Link from "next/link";
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/db";
import { campaigns } from "@/db/schema";
import { requireStaff } from "@/lib/auth";
import { withViews } from "@/lib/campaigns";
import { CAMPAIGN_STATUSES, type CampaignStatus } from "@/lib/constants";
import { formatDate, priceFrom } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AdminCampaigns({ searchParams }: { searchParams: Promise<{ archived?: string }> }) {
  const user = await requireStaff();
  const { archived } = await searchParams;
  const own = user.role === "admin" ? undefined : eq(campaigns.organizerId, user.id);
  const rows = await db
    .select({ c: campaigns })
    .from(campaigns)
    .where(and(own, archived ? isNotNull(campaigns.archivedAt) : isNull(campaigns.archivedAt)))
    .orderBy(desc(campaigns.createdAt));
  const views = await withViews(rows.map((r) => ({ c: r.c, category: null })));
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl md:text-4xl">{archived ? "Архив закупок" : "Закупки"}</h1>
        <div className="flex gap-2">
          <Link href={archived ? "/admin/campaigns" : "/admin/campaigns?archived=1"} className="btn btn-outline btn-sm">{archived ? "Активные" : "Архив"}</Link>
          <Link href="/admin/campaigns/new" className="btn btn-primary btn-sm">Создать закупку</Link>
        </div>
      </div>
      <div className="card table-wrap">
        <table className="table">
          <thead>
            <tr><th>Название</th><th>Статус</th><th>Цена</th><th>Прогресс</th><th>Окончание</th><th /></tr>
          </thead>
          <tbody>
            {views.map((v) => (
              <tr key={v.c.id}>
                <td className="font-medium">{v.c.title}</td>
                <td>
                  <span className="badge">{CAMPAIGN_STATUSES[v.c.status as CampaignStatus]}</span>
                  {v.pendingDecision && <span className="badge badge-olive ml-1">Нужно решение</span>}
                </td>
                <td className="whitespace-nowrap">{v.items.count ? priceFrom(v.items.min, v.items.max) : "—"}</td>
                <td className="min-w-[180px] text-xs">{v.progressText} ({v.percent}%)</td>
                <td className="whitespace-nowrap">{formatDate(v.c.endsAt, true)}</td>
                <td><Link href={`/admin/campaigns/${v.c.id}`} className="btn btn-outline btn-sm">Открыть</Link></td>
              </tr>
            ))}
            {!views.length && <tr><td colSpan={6} className="text-center text-muted">Закупок нет</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
