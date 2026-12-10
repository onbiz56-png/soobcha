import Link from "next/link";
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/db";
import { campaigns } from "@/db/schema";
import { requireStaff } from "@/lib/auth";
import { withViews } from "@/lib/campaigns";
import { formatDate, priceFrom } from "@/lib/format";
import CampaignStatusSelect from "@/components/CampaignStatusSelect";
import DeleteCampaignButton from "@/components/DeleteCampaignButton";
import ResetShopButton from "@/components/ResetShopButton";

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
          <Link href={archived ? "/admin/campaigns" : "/admin/campaigns?archived=1"} className="btn btn-outline btn-sm">
            {archived ? "Активные" : "Архив"}
          </Link>
          <Link href="/admin/campaigns/new" className="btn btn-primary btn-sm">
            Создать закупку
          </Link>
        </div>
      </div>
      {user.role === "admin" && (
        <div className="card mb-6 border-red-200 p-5">
          <h2 className="text-lg">Одна общая закупка</h2>
          <p className="mt-1 text-sm text-muted">
            Сохранит только товары (названия, цены, фото, варианты, вес), удалит все закупки и заказы и создаст одну общую закупку со стопом по весу.
          </p>
          <div className="mt-3">
            <ResetShopButton />
          </div>
        </div>
      )}
      <div className="card table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Название</th>
              <th>Статус</th>
              <th>Цена</th>
              <th>Прогресс</th>
              <th>Окончание</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {views.map((v) => (
              <tr key={v.c.id}>
                <td className="font-medium">
                  <Link
                    href={`/admin/campaigns/${v.c.id}`}
                    className="text-ink underline-offset-4 transition hover:text-olive hover:underline"
                  >
                    {v.displayTitle}
                  </Link>
                  {v.c.brandId && <span className="badge ml-2 text-[10px]">Бренд</span>}
                </td>
                <td>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <CampaignStatusSelect campaignId={v.c.id} status={v.c.status} />
                    {v.pendingDecision && <span className="badge badge-olive text-[10px]">Нужно решение</span>}
                    {v.c.status !== "open" && v.c.status !== "goal_reached" && v.c.status !== "scheduled" && (
                      <span className="badge text-[10px] !border-amber-300 !bg-amber-50 !text-amber-800">Товары не видны в каталоге</span>
                    )}
                  </div>
                </td>
                <td className="whitespace-nowrap">{v.items.count ? priceFrom(v.items.min, v.items.max) : "—"}</td>
                <td className="min-w-[180px] text-xs">
                  {v.progressText} ({v.percent}%)
                </td>
                <td className="whitespace-nowrap">{formatDate(v.c.endsAt, true)}</td>
                <td>
                  <div className="flex items-center justify-end gap-2">
                    <DeleteCampaignButton campaignId={v.c.id} title={v.displayTitle} redirectTo="" compact />
                  </div>
                </td>
              </tr>
            ))}
            {!views.length && (
              <tr>
                <td colSpan={6} className="text-center text-muted">
                  Закупок нет
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
