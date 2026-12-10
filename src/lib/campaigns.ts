import "server-only";
import { randomInt } from "node:crypto";
import { and, asc, desc, eq, ilike, inArray, lte, notInArray, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { campaignItems, campaigns, categories, orderItems, orders, type Campaign, type Order } from "@/db/schema";
import {
  CAMPAIGN_STATUSES,
  EXCLUDED_ORDER_STATUSES,
  ORDER_STATUSES,
  type CampaignStatus,
  type OrderStatus,
} from "./constants";
import { formatCampaignTitle, getDefaultCampaignTerms, getItemSummaries, resolveCampaignTerms, type ItemSummary } from "./catalog";
import { descendantIds } from "./category-tree";
import { formatMoney, formatNumber, formatWeight, plural } from "./format";
import { audit, notifyMany, notifyUser, notifyAdmins } from "./notify";
import { canRequestPayments, nextCollectionStatus, progressValue, type Stats } from "./order-money";
import { commissionBreakdown, getShopSettings } from "./shop-settings";

export { progressValue } from "./order-money";
export type { Stats } from "./order-money";

const EMPTY: Stats = { amount: 0, orders: 0, units: 0, weight: 0 };

export async function getStats(ids: number[]) {
  const map = new Map<number, Stats>();
  if (!ids.length) return map;
  const rows = await db
    .select({
      id: orders.campaignId,
      amount: sql<number>`coalesce(sum(${orders.total}),0)::int`,
      count: sql<number>`count(*)::int`,
      units: sql<number>`coalesce(sum(${orders.quantity}),0)::int`,
      weight: sql<number>`coalesce(sum(${orders.weightGrams}),0)::int`,
    })
    .from(orders)
    .where(and(inArray(orders.campaignId, ids), notInArray(orders.status, [...EXCLUDED_ORDER_STATUSES])))
    .groupBy(orders.campaignId);
  for (const r of rows) map.set(r.id, { amount: r.amount, orders: r.count, units: r.units, weight: r.weight ?? 0 });
  return map;
}

/** Вес, собранный за последние N дней (для прогноза стопа, вариант 3) */
export async function getRecentWeight(campaignId: number, days = 7) {
  const since = new Date(Date.now() - days * 86400000);
  const [r] = await db
    .select({ w: sql<number>`coalesce(sum(${orders.weightGrams}),0)::int` })
    .from(orders)
    .where(and(eq(orders.campaignId, campaignId), notInArray(orders.status, [...EXCLUDED_ORDER_STATUSES]), sql`${orders.createdAt} >= ${since}`));
  return r?.w ?? 0;
}

export function formatGoalValue(goalType: string, v: number) {
  if (goalType === "amount") return formatMoney(v);
  if (goalType === "weight") return formatWeight(v);
  if (goalType === "orders") return `${formatNumber(v)}`;
  return `${formatNumber(v)}`;
}

export type CampaignView = {
  c: Campaign;
  displayTitle: string;
  category: { name: string; slug: string } | null;
  stats: Stats;
  value: number;
  percent: number;
  remaining: number;
  goalReached: boolean;
  canJoin: boolean;
  pendingDecision: boolean;
  msLeft: number;
  progressText: string;
  remainingText: string;
  items: ItemSummary;
};

export function describeCampaign(
  c: Campaign,
  category: { name: string; slug: string } | null,
  stats: Stats,
  now: Date,
  items?: ItemSummary,
): CampaignView {
  const value = progressValue(c, stats);
  const goalReached = value >= c.goalTarget;
  const percent = Math.min(100, Math.round((value / Math.max(1, c.goalTarget)) * 100));
  const remaining = Math.max(0, c.goalTarget - value);
  const msLeft = c.endsAt.getTime() - now.getTime();
  const statusOk = c.status === "open" || (c.status === "goal_reached" && !c.closeOnGoal);
  const notFull = c.maxTarget == null || value < c.maxTarget;
  const canJoin = statusOk && now >= c.startsAt && msLeft > 0 && notFull;
  const pendingDecision = c.status === "open" && msLeft <= 0 && !goalReached;
  let progressText: string;
  let remainingText: string;
  if (c.goalType === "amount") {
    progressText = `Собрано ${formatMoney(value)} из ${formatMoney(c.goalTarget)}`;
    remainingText = remaining > 0 ? `Ещё ${formatMoney(remaining)} до цели` : "Цель набрана";
  } else if (c.goalType === "orders") {
    progressText = `Набрано ${formatNumber(value)} из ${formatNumber(c.goalTarget)} ${plural(c.goalTarget, "заказа", "заказов", "заказов")}`;
    remainingText = remaining > 0 ? `Ещё ${remaining} ${plural(remaining, "заказ", "заказа", "заказов")} до цели` : "Цель набрана";
  } else if (c.goalType === "weight") {
    progressText = `Собрано ${formatWeight(value)} из ${formatWeight(c.goalTarget)}`;
    remainingText = remaining > 0 ? `Ещё ${formatWeight(remaining)} до стопа` : "Стоп собран";
  } else {
    progressText = `Набрано ${formatNumber(value)} из ${formatNumber(c.goalTarget)} ${plural(c.goalTarget, "единицы", "единиц", "единиц")}`;
    remainingText = remaining > 0 ? `Ещё ${remaining} ${plural(remaining, "единица", "единицы", "единиц")} до цели` : "Цель набрана";
  }
  const itemSummary = items ?? { count: 0, min: c.unitPrice, max: c.unitPrice };
  return {
    c,
    displayTitle: formatCampaignTitle(c),
    category,
    stats,
    value,
    percent,
    remaining,
    goalReached,
    canJoin,
    pendingDecision,
    msLeft,
    progressText,
    remainingText,
    items: itemSummary,
  };
}

export async function withViews(
  rows: { c: Campaign; category: { name: string; slug: string } | null }[],
  now = new Date(),
): Promise<CampaignView[]> {
  const ids = rows.map((r) => r.c.id);
  const [stats, summaries] = await Promise.all([getStats(ids), getItemSummaries(ids)]);
  return rows.map((r) => describeCampaign(r.c, r.category, stats.get(r.c.id) ?? EMPTY, now, summaries.get(r.c.id)));
}

const catSel = { name: categories.name, slug: categories.slug };

export type CatalogFilters = {
  q?: string;
  category?: string;
  brandId?: number;
  brandCategoryIds?: number[];
  status?: string;
  sort?: string;
  limit?: number;
};

export async function listPublicCampaigns(f: CatalogFilters = {}): Promise<CampaignView[]> {
  const conds: (SQL | undefined)[] = [];
  const st = f.status ?? "";
  if (st === "open") conds.push(eq(campaigns.status, "open"));
  else if (st === "goal") conds.push(eq(campaigns.status, "goal_reached"));
  else if (st === "scheduled") conds.push(eq(campaigns.status, "scheduled"));
  else if (st === "closed") conds.push(inArray(campaigns.status, ["supplier", "in_transit", "ready", "completed"]));
  else conds.push(inArray(campaigns.status, ["scheduled", "open", "goal_reached"]));

  conds.push(sql`${campaigns.archivedAt} is null`);

  // Если передан конкретный brandId (на странице бренда), фильтруем по нему;
  // в общем списке показываем все открытые закупки (включая брендовые).
  if (f.brandId) {
    conds.push(eq(campaigns.brandId, f.brandId));
  }

  if (f.category) {
    const all = await db.select().from(categories);
    const cat = all.find((c) => c.slug === f.category);
    conds.push(cat ? inArray(campaigns.categoryId, descendantIds(all, cat.id)) : sql`false`);
  }

  if (f.brandCategoryIds?.length) conds.push(inArray(campaigns.brandCategoryId, f.brandCategoryIds));

  if (f.q) {
    const like = `%${f.q.replace(/[%_]/g, "")}%`;
    conds.push(
      or(
        ilike(campaigns.title, like),
        ilike(campaigns.brand, like),
        ilike(categories.name, like),
        sql`exists (select 1 from ${campaignItems} where ${campaignItems.campaignId} = ${campaigns.id} and ${campaignItems.isActive} and ${campaignItems.title} ilike ${like})`,
      ),
    );
  }

  const sort = f.sort ?? "new";
  const orderBy =
    sort === "price_asc"
      ? asc(campaigns.unitPrice)
      : sort === "price_desc"
        ? desc(campaigns.unitPrice)
        : sort === "ending"
          ? asc(campaigns.endsAt)
          : desc(campaigns.createdAt);

  const rows = await db
    .select({ c: campaigns, category: catSel })
    .from(campaigns)
    .leftJoin(categories, eq(categories.id, campaigns.categoryId))
    .where(and(...conds))
    .orderBy(orderBy);

  let views = await withViews(rows);
  if (sort === "popular") views = views.sort((a, b) => b.stats.orders - a.stats.orders);
  return f.limit ? views.slice(0, f.limit) : views;
}

export async function getCampaignBySlug(slug: string) {
  const rows = await db
    .select({ c: campaigns, category: catSel })
    .from(campaigns)
    .leftJoin(categories, eq(categories.id, campaigns.categoryId))
    .where(eq(campaigns.slug, slug))
    .limit(1);
  if (!rows[0]) return null;
  return (await withViews([rows[0]]))[0];
}

export async function getCampaignById(id: number) {
  const rows = await db
    .select({ c: campaigns, category: catSel })
    .from(campaigns)
    .leftJoin(categories, eq(categories.id, campaigns.categoryId))
    .where(eq(campaigns.id, id))
    .limit(1);
  if (!rows[0]) return null;
  return (await withViews([rows[0]]))[0];
}

/* ------------------------------ бизнес-логика ------------------------------ */

async function getEffectivePaymentText(c: Campaign) {
  const defaults = await getDefaultCampaignTerms();
  return resolveCampaignTerms(c, defaults).paymentInstructions;
}

/** Рассылка реквизитов: участие подтверждено → ожидает оплаты */
export async function requestPayments(campaignId: number, actorId: number | null) {
  const result = await db.transaction(async (tx) => {
    const locked = await tx.execute(sql`select id from campaigns where id = ${campaignId} for update`);
    if (!locked.rows.length) return null;
    const [c] = await tx.select().from(campaigns).where(eq(campaigns.id, campaignId)).limit(1);
    if (!c || !canRequestPayments(c.status as CampaignStatus)) return null;
    const changed = await tx
      .update(orders)
      .set({ status: "awaiting_payment", updatedAt: new Date() })
      .where(and(eq(orders.campaignId, campaignId), eq(orders.status, "joined")))
      .returning();
    return { c, changed };
  });
  if (!result || !result.changed.length) return 0;

  const { c, changed } = result;
  const payText = await getEffectivePaymentText(c);
  const fullTitle = formatCampaignTitle(c);
  for (const o of changed) {
    await notifyUser(o.userId, {
      title: `Закупка «${fullTitle}» собрана — оплатите заказ ${o.number}`,
      body: `Сумма к оплате: ${formatMoney(o.total)}.\n${payText}\nПосле оплаты нажмите «Я оплатил(а)» в личном кабинете.`,
      link: `/account/orders/${o.number}`,
    });
  }
  await audit(actorId, "Рассылка реквизитов", "campaign", campaignId, `Заказов: ${changed.length}`);
  return changed.length;
}

type GoalTransition = { c: Campaign; to: CampaignStatus };

async function handleGoalTransition(transition: GoalTransition, actorId: number | null) {
  const { c, to } = transition;
  const fullTitle = formatCampaignTitle(c);
  if (to === "goal_reached") {
    await audit(actorId, "Цель набрана", "campaign", c.id, fullTitle);
    const parts = await db.select({ userId: orders.userId }).from(orders).where(eq(orders.campaignId, c.id));
    await notifyMany(
      parts.map((p) => p.userId),
      {
        title: `Цель закупки «${fullTitle}» набрана!`,
        body: c.closeOnGoal ? "Сбор закрыт. Скоро пришлём реквизиты для оплаты." : "Приём заказов продолжается до окончания срока.",
        link: `/campaigns/${c.slug}`,
      },
    );
    await notifyAdmins({ title: `Цель набрана: «${fullTitle}»`, link: `/admin/campaigns/${c.id}` });
    if (c.closeOnGoal) await requestPayments(c.id, actorId);
    return;
  }

  if (c.status === "goal_reached" && to === "open") {
    await audit(actorId, "Сбор повторно открыт", "campaign", c.id, "После изменения заказа фактический прогресс стал ниже цели");
    await notifyAdmins({ title: `Сбор повторно открыт: «${fullTitle}»`, link: `/admin/campaigns/${c.id}` });
  }
}

/** Перепроверяет цель в обе стороны только на этапе сбора. */
export async function checkGoal(campaignId: number, actorId: number | null = null) {
  const transition = await db.transaction(async (tx): Promise<GoalTransition | null> => {
    const locked = await tx.execute(sql`select id from campaigns where id = ${campaignId} for update`);
    if (!locked.rows.length) return null;
    const [c] = await tx.select().from(campaigns).where(eq(campaigns.id, campaignId)).limit(1);
    if (!c || !["open", "goal_reached"].includes(c.status)) return null;

    const statRows = await tx
      .select({
        amount: sql<number>`coalesce(sum(${orders.total}),0)::int`,
        count: sql<number>`count(*)::int`,
        units: sql<number>`coalesce(sum(${orders.quantity}),0)::int`,
        weight: sql<number>`coalesce(sum(${orders.weightGrams}),0)::int`,
      })
      .from(orders)
      .where(and(eq(orders.campaignId, campaignId), notInArray(orders.status, [...EXCLUDED_ORDER_STATUSES])));
    const stats: Stats = { amount: statRows[0].amount, orders: statRows[0].count, units: statRows[0].units, weight: statRows[0].weight ?? 0 };
    const to = nextCollectionStatus(c.status as CampaignStatus, progressValue(c, stats) >= c.goalTarget);
    if (to === c.status) return null;

    const updated = await tx
      .update(campaigns)
      .set({ status: to, updatedAt: new Date() })
      .where(and(eq(campaigns.id, campaignId), eq(campaigns.status, c.status)))
      .returning({ id: campaigns.id });
    return updated.length ? { c, to } : null;
  });
  if (!transition) return false;
  await handleGoalTransition(transition, actorId);
  return transition.to === "goal_reached";
}

let lastSync = 0;
export async function syncCampaigns(force = false) {
  const nowMs = Date.now();
  if (!force && nowMs - lastSync < 8000) return;
  lastSync = nowMs;
  const now = new Date();
  await db
    .update(campaigns)
    .set({ status: "open", updatedAt: now })
    .where(and(eq(campaigns.status, "scheduled"), lte(campaigns.startsAt, now)));
  const collecting = await db
    .select({ id: campaigns.id })
    .from(campaigns)
    .where(inArray(campaigns.status, ["open", "goal_reached"]));
  for (const c of collecting) await checkGoal(c.id);
  const needPay = await db
    .selectDistinct({ id: campaigns.id })
    .from(campaigns)
    .innerJoin(orders, eq(orders.campaignId, campaigns.id))
    .where(
      and(
        eq(campaigns.status, "goal_reached"),
        eq(orders.status, "joined"),
        or(eq(campaigns.closeOnGoal, true), lte(campaigns.endsAt, now)),
      ),
    );
  for (const n of needPay) await requestPayments(n.id, null);
}

export type JoinLine = { itemId: number; variantIndex: number; quantity: number };

export type JoinInput = {
  campaignId: number;
  userId: number;
  lines: JoinLine[];
  deliveryMethod: string;
  deliveryAddress: string;
  contactName: string;
  contactPhone: string;
  comment: string;
};

export async function joinCampaign(input: JoinInput): Promise<{ error: string } | { number: string }> {
  if (!input.lines.length) return { error: "Выберите хотя бы один товар" };
  const res = await db.transaction(async (tx) => {
    const locked = await tx.execute(sql`select id from campaigns where id = ${input.campaignId} for update`);
    if (!locked.rows.length) return { error: "Закупка не найдена" };
    const [c] = await tx.select().from(campaigns).where(eq(campaigns.id, input.campaignId)).limit(1);
    const now = new Date();
    const statRows = await tx
      .select({
        amount: sql<number>`coalesce(sum(${orders.total}),0)::int`,
        count: sql<number>`count(*)::int`,
        units: sql<number>`coalesce(sum(${orders.quantity}),0)::int`,
        weight: sql<number>`coalesce(sum(${orders.weightGrams}),0)::int`,
      })
      .from(orders)
      .where(and(eq(orders.campaignId, c.id), notInArray(orders.status, [...EXCLUDED_ORDER_STATUSES])));
    const stats: Stats = { amount: statRows[0].amount, orders: statRows[0].count, units: statRows[0].units, weight: statRows[0].weight ?? 0 };
    const view = describeCampaign(c, null, stats, now);
    if (!view.canJoin) return { error: "Сбор по этой закупке завершён или не открыт" };

    const defaults = await getDefaultCampaignTerms();
    const terms = resolveCampaignTerms(c, defaults);
    if (!terms.deliveryMethods.includes(input.deliveryMethod)) return { error: "Выберите способ получения" };

    const catalog = await tx
      .select()
      .from(campaignItems)
      .where(and(eq(campaignItems.campaignId, c.id), eq(campaignItems.isActive, true)));
    const byId = new Map(catalog.map((i) => [i.id, i]));
    const rows: { itemId: number; title: string; variant: string; quantity: number; unitPrice: number; total: number; weightGrams: number }[] = [];
    const seen = new Set<string>();

    for (const l of input.lines) {
      const item = byId.get(l.itemId);
      if (!item) return { error: "Одного из выбранных товаров нет в этой закупке. Обновите страницу и повторите." };
      if (!Number.isInteger(l.quantity) || l.quantity < 1 || l.quantity > 99) return { error: "Некорректное количество" };

      let variant = "";
      let unitPrice = item.price;

      const configs = item.variantConfigs?.length
        ? item.variantConfigs
        : item.variants.map((name) => ({ name, images: [], price: null }));

      if (configs.length) {
        if (!Number.isInteger(l.variantIndex) || l.variantIndex < 0 || l.variantIndex >= configs.length) {
          return { error: `«${item.title}»: выберите ${item.variantLabel.toLowerCase()}` };
        }
        variant = configs[l.variantIndex].name;
        if (configs[l.variantIndex].price && configs[l.variantIndex].price! > 0) {
          unitPrice = configs[l.variantIndex].price!;
        }
      }

      const key = `${item.id}|${variant}`;
      if (seen.has(key)) return { error: "Повторяющаяся позиция в заказе" };
      seen.add(key);
      rows.push({ itemId: item.id, title: item.title, variant, quantity: l.quantity, unitPrice, total: unitPrice * l.quantity, weightGrams: (item.weightGrams ?? 0) * l.quantity });
    }

    const total = rows.reduce((sum, r) => sum + r.total, 0);
    const units = rows.reduce((sum, r) => sum + r.quantity, 0);
    const weightGrams = rows.reduce((sum, r) => sum + r.weightGrams, 0);
    if (units > 999) return { error: "Слишком большой заказ. Разбейте его на несколько." };
    const add = c.goalType === "orders" ? 1 : c.goalType === "units" ? units : c.goalType === "weight" ? weightGrams : total;
    if (c.maxTarget != null && view.value + add > c.maxTarget) return { error: "Превышен максимальный объём закупки. Уменьшите количество." };

    const shop = await getShopSettings();
    const commission = commissionBreakdown(total, shop.commissionPercent).commission;

    const number = `ЗК-${randomInt(100000, 999999)}`;
    const [order] = await tx
      .insert(orders)
      .values({
        number,
        userId: input.userId,
        campaignId: c.id,
        variant: "",
        quantity: units,
        unitPrice: Math.round(total / units),
        total,
        commission,
        weightGrams,
        status: "joined",
        deliveryMethod: input.deliveryMethod,
        deliveryAddress: input.deliveryAddress,
        contactName: input.contactName,
        contactPhone: input.contactPhone,
        comment: input.comment,
      })
      .returning({ id: orders.id });
    await tx.insert(orderItems).values(rows.map((r) => ({ ...r, orderId: order.id })));
    return { number, title: formatCampaignTitle(c), total };
  });

  if ("error" in res) return { error: res.error as string };
  await notifyUser(input.userId, {
    title: `Вы в закупке! Заказ ${res.number}`,
    body: `«${res.title}», сумма ${formatMoney(res.total)}. Оплата не требуется сейчас: реквизиты придут, когда закупка наберёт цель.`,
    link: `/account/orders/${res.number}`,
  });
  await checkGoal(input.campaignId);
  return { number: res.number };
}

const ORDER_PROPAGATION: Partial<Record<CampaignStatus, { from: OrderStatus[]; to: OrderStatus; text: string }>> = {
  supplier: { from: ["paid"], to: "handed_to_supplier", text: "Заказ передан поставщику" },
  in_transit: { from: ["paid", "handed_to_supplier"], to: "in_transit", text: "Заказ в пути" },
  ready: { from: ["paid", "handed_to_supplier", "in_transit"], to: "ready", text: "Заказ готов к получению" },
};

export async function setCampaignStatus(id: number, status: CampaignStatus, actorId: number, note = "") {
  const [c] = await db.select().from(campaigns).where(eq(campaigns.id, id)).limit(1);
  if (!c) return;
  const fullTitle = formatCampaignTitle(c);
  const archived = status === "cancelled" ? new Date() : null;
  await db
    .update(campaigns)
    .set({
      status,
      updatedAt: new Date(),
      ...(status === "cancelled" ? { archivedAt: archived } : {}),
      ...(status === "draft" ? { archivedAt: null } : {}),
    })
    .where(eq(campaigns.id, id));
  await audit(actorId, "Смена статуса закупки", "campaign", id, `${CAMPAIGN_STATUSES[c.status as CampaignStatus]} → ${CAMPAIGN_STATUSES[status]} ${note}`.trim());

  if (status === "cancelled") {
    const list = await db.select().from(orders).where(eq(orders.campaignId, id));
    for (const o of list) {
      if (["cancelled", "refunded", "received", "refund_pending"].includes(o.status)) continue;
      const wasPaid = ["paid", "handed_to_supplier", "in_transit", "ready"].includes(o.status);
      await db
        .update(orders)
        .set({ status: wasPaid ? "refund_pending" : "cancelled", updatedAt: new Date() })
        .where(eq(orders.id, o.id));
      await notifyUser(o.userId, {
        title: `Закупка «${fullTitle}» отменена`,
        body: wasPaid ? `По заказу ${o.number} оформляется возврат ${formatMoney(o.total)}.` : `Заказ ${o.number} отменён, оплата не требуется.`,
        link: `/account/orders/${o.number}`,
      });
    }
    return;
  }
  const prop = ORDER_PROPAGATION[status];
  if (prop) {
    const changed = await db
      .update(orders)
      .set({ status: prop.to, updatedAt: new Date() })
      .where(and(eq(orders.campaignId, id), inArray(orders.status, prop.from)))
      .returning();
    for (const o of changed) {
      await notifyUser(o.userId, {
        title: `${prop.text}: ${o.number}`,
        body: `Закупка «${fullTitle}» — ${CAMPAIGN_STATUSES[status]}.`,
        link: `/account/orders/${o.number}`,
      });
    }
  }
  await checkGoal(id, actorId);
}

export async function setOrderStatus(
  orderId: number,
  status: OrderStatus,
  actorId: number,
  allowedFrom?: readonly OrderStatus[],
) {
  const [found] = await db.select({ campaignId: orders.campaignId }).from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!found) return false;

  const result = await db.transaction(async (tx) => {
    const locked = await tx.execute(sql`select id from campaigns where id = ${found.campaignId} for update`);
    if (!locked.rows.length) return null;
    const [c] = await tx.select().from(campaigns).where(eq(campaigns.id, found.campaignId)).limit(1);
    const [current] = await tx.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    if (
      !c ||
      !current ||
      current.status === status ||
      (allowedFrom && !allowedFrom.includes(current.status as OrderStatus))
    ) {
      return null;
    }

    const now = new Date();
    const changed = await tx
      .update(orders)
      .set({
        status,
        updatedAt: now,
        ...(status === "paid" ? { paidAt: now } : {}),
        ...(status === "refunded" ? { refundedAt: now } : {}),
      })
      .where(and(eq(orders.id, orderId), eq(orders.status, current.status)))
      .returning();
    if (!changed.length) return null;

    let transition: GoalTransition | null = null;
    if (["open", "goal_reached"].includes(c.status)) {
      const statRows = await tx
        .select({
          amount: sql<number>`coalesce(sum(${orders.total}),0)::int`,
          count: sql<number>`count(*)::int`,
          units: sql<number>`coalesce(sum(${orders.quantity}),0)::int`,
          weight: sql<number>`coalesce(sum(${orders.weightGrams}),0)::int`,
        })
        .from(orders)
        .where(and(eq(orders.campaignId, c.id), notInArray(orders.status, [...EXCLUDED_ORDER_STATUSES])));
      const stats: Stats = { amount: statRows[0].amount, orders: statRows[0].count, units: statRows[0].units, weight: statRows[0].weight ?? 0 };
      const to = nextCollectionStatus(c.status as CampaignStatus, progressValue(c, stats) >= c.goalTarget);
      if (to !== c.status) {
        const updated = await tx
          .update(campaigns)
          .set({ status: to, updatedAt: now })
          .where(and(eq(campaigns.id, c.id), eq(campaigns.status, c.status)))
          .returning({ id: campaigns.id });
        if (updated.length) transition = { c, to };
      }
    }

    return { previous: current, order: changed[0], transition };
  });
  if (!result) return false;

  const { previous, order: o, transition } = result;
  await audit(actorId, "Смена статуса заказа", "order", o.number, `${ORDER_STATUSES[previous.status as OrderStatus]} → ${ORDER_STATUSES[status]}`);
  await notifyUser(o.userId, {
    title: `Заказ ${o.number}: ${ORDER_STATUSES[status]}`,
    body: status === "paid" ? "Оплата получена, спасибо!" : status === "refunded" ? `Возврат ${formatMoney(o.total)} выполнен.` : status === "refund_pending" ? "Мы оформляем возврат средств." : "",
    link: `/account/orders/${o.number}`,
  });
  if (transition) await handleGoalTransition(transition, actorId);
  return true;
}

export type OrderRow = Order & { campaignTitle: string; campaignSlug: string; image: string | null };
