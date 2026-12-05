import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { orders, users } from "@/db/schema";
import {
  archiveCampaignAction,
  changeCampaignStatusAction,
  closeCampaignAction,
  extendCampaignAction,
  requestPaymentsAction,
} from "@/app/actions/admin";
import { requireStaff } from "@/lib/auth";
import { getCampaignById } from "@/lib/campaigns";
import { getBrandOptions } from "@/lib/brands";
import { getCampaignItems, getCampaignSections, getOrderLines, linesSummary, listProducts } from "@/lib/catalog";
import { CAMPAIGN_STATUSES, type CampaignStatus } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { getCategories } from "@/lib/queries";
import CampaignForm from "@/components/CampaignForm";
import DeleteCampaignButton from "@/components/DeleteCampaignButton";
import ItemsAdmin from "@/components/ItemsAdmin";
import OrderAdminTable from "@/components/OrderAdminTable";
import ProgressBar from "@/components/ProgressBar";

export const dynamic = "force-dynamic";

function toMskInput(d: Date | string | null | undefined) {
  const date = d instanceof Date ? d : d ? new Date(d) : new Date();
  const safe = Number.isNaN(date.getTime()) ? new Date() : date;
  return new Date(safe.getTime() + 3 * 3600000).toISOString().slice(0, 16);
}

export default async function AdminCampaignPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const { id } = await params;
  const { saved } = await searchParams;
  const user = await requireStaff();
  const numId = Number(id);
  if (!Number.isFinite(numId)) notFound();

  const v = await getCampaignById(numId);
  if (!v) notFound();
  if (user.role !== "admin" && v.c.organizerId !== user.id) redirect("/admin");
  const { c } = v;

  const [cats, orgs, rows, items, sections, brandOptions, libraryProducts] = await Promise.all([
    getCategories(),
    db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.role, ["admin", "organizer"])),
    db
      .select({ o: orders, email: users.email })
      .from(orders)
      .innerJoin(users, eq(users.id, orders.userId))
      .where(eq(orders.campaignId, c.id))
      .orderBy(desc(orders.createdAt)),
    getCampaignItems(c.id, { all: true }),
    getCampaignSections(c.id),
    getBrandOptions(),
    listProducts(),
  ]);

  const lines = rows.length ? await getOrderLines(rows.map((r) => r.o.id)) : new Map();
  const joined = rows.filter((r) => r.o.status === "joined").length;
  const endsAtTime = c.endsAt instanceof Date ? c.endsAt.getTime() : c.endsAt ? new Date(c.endsAt).getTime() : Date.now();

  return (
    <div className="space-y-8">
      <div>
        <Link href="/admin/campaigns" className="text-sm text-muted hover:text-olive">← Все закупки</Link>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl md:text-4xl">{v.displayTitle}</h1>
          <Link href={`/campaigns/${c.slug}`} className="btn btn-outline btn-sm">Открыть на сайте</Link>
        </div>
        {saved && <p className="mt-3 rounded-xl bg-beige px-4 py-3 text-sm">Закупка создана. Теперь выберите товары со склада или создайте новые в блоке «Каталог закупки» ниже.</p>}
      </div>

      <section className="card space-y-4 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="badge badge-olive">{CAMPAIGN_STATUSES[c.status as CampaignStatus] ?? c.status}</span>
          {c.archivedAt && <span className="badge">В архиве</span>}
          <span className="text-sm text-muted">Окончание сбора: {formatDate(c.endsAt, true)} МСК · продлений: {c.extensionCount ?? 0}</span>
        </div>
        <ProgressBar percent={v.percent} reached={v.goalReached} />
        <p className="text-sm">{v.progressText} · {v.remainingText}</p>

        {v.pendingDecision && (
          <div className="rounded-xl border border-olive p-4">
            <h2 className="text-lg">Срок вышел, цель не набрана</h2>
            <p className="mt-1 text-sm text-muted">Продлите сбор или закройте закупку.</p>
            <div className="mt-3 flex flex-wrap items-end gap-4">
              <form action={extendCampaignAction} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="id" value={c.id} />
                <div>
                  <label className="label" htmlFor="ext">Новая дата окончания (МСК)</label>
                  <input id="ext" type="datetime-local" name="endsAt" required defaultValue={toMskInput(new Date(Date.now() + 7 * 86400000))} className="input" />
                </div>
                <button className="btn btn-primary">Продлить</button>
              </form>
              <form action={closeCampaignAction}>
                <input type="hidden" name="id" value={c.id} />
                <button className="btn btn-outline">Закрыть и в архив</button>
              </form>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-end gap-4 border-t border-line pt-4">
          <form action={changeCampaignStatusAction} className="flex items-end gap-2">
            <input type="hidden" name="id" value={c.id} />
            <div>
              <label className="label" htmlFor="st">Статус закупки</label>
              <select id="st" name="status" defaultValue={c.status} className="input !w-auto">
                {Object.entries(CAMPAIGN_STATUSES).map(([k, t]) => (
                  <option key={k} value={k}>{t}</option>
                ))}
              </select>
            </div>
            <button className="btn btn-outline">Изменить</button>
          </form>
          {!v.pendingDecision && ["open", "goal_reached"].includes(c.status) && (
            <form action={extendCampaignAction} className="flex items-end gap-2">
              <input type="hidden" name="id" value={c.id} />
              <div>
                <label className="label" htmlFor="ext2">Продлить до (МСК)</label>
                <input id="ext2" type="datetime-local" name="endsAt" required defaultValue={toMskInput(new Date(endsAtTime + 3 * 86400000))} className="input" />
              </div>
              <button className="btn btn-outline">Продлить</button>
            </form>
          )}
          {c.status === "goal_reached" && joined > 0 && (
            <form action={requestPaymentsAction}>
              <input type="hidden" name="id" value={c.id} />
              <button className="btn btn-primary">Разослать реквизиты ({joined})</button>
            </form>
          )}
          <form action={archiveCampaignAction}>
            <input type="hidden" name="id" value={c.id} />
            {c.archivedAt && <input type="hidden" name="restore" value="1" />}
            <button className="btn btn-outline">{c.archivedAt ? "Вернуть из архива" : "В архив"}</button>
          </form>
          <DeleteCampaignButton campaignId={c.id} title={v.displayTitle} redirectTo="/admin/campaigns" />
        </div>
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl">Участники и оплаты ({rows.length})</h2>
          <a href={`/api/admin/export?campaignId=${c.id}`} className="btn btn-outline btn-sm">Выгрузить CSV</a>
        </div>
        <OrderAdminTable rows={rows.map((r) => ({ o: r.o, title: v.displayTitle, email: r.email, summary: linesSummary(lines.get(r.o.id), 10) }))} showCampaign={false} />
      </section>

      <ItemsAdmin
        campaignId={c.id}
        items={items}
        sections={sections}
        categories={cats}
        libraryProducts={libraryProducts}
        canManageGlobals={user.role === "admin"}
      />

      <section>
        <h2 className="mb-3 text-2xl">Редактирование закупки</h2>
        <div className="max-w-3xl">
          <CampaignForm campaign={c} categories={cats} organizers={orgs} brandOptions={brandOptions} isAdmin={user.role === "admin"} />
        </div>
      </section>
    </div>
  );
}
