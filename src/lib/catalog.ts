import "server-only";
import { and, asc, desc, eq, ilike, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  campaignItems,
  campaignSections,
  campaigns,
  orderItems,
  products,
  settings,
  type Campaign,
  type CampaignItem,
  type CampaignSection,
  type DefaultCampaignTerms,
  type OrderItem,
  type Product,
} from "@/db/schema";
import { DEFAULT_TERMS_KEY, FALLBACK_CAMPAIGN_TERMS } from "./constants";

/** Форматирует название закупки с её номером: «Детские кроссовки, закупка 1» */
export function formatCampaignTitle(c: Pick<Campaign, "title" | "campaignNumber">) {
  const num = c.campaignNumber || 1;
  return `${c.title}, закупка ${num}`;
}

/** Получение общих условий закупки, заданных один раз в настройках */
export async function getDefaultCampaignTerms(): Promise<DefaultCampaignTerms> {
  const [row] = await db.select().from(settings).where(eq(settings.key, DEFAULT_TERMS_KEY)).limit(1);
  if (!row || !row.value || typeof row.value !== "object") {
    return FALLBACK_CAMPAIGN_TERMS;
  }
  return {
    ...FALLBACK_CAMPAIGN_TERMS,
    ...(row.value as Partial<DefaultCampaignTerms>),
  };
}

/** Возвращает итоговые условия закупки (индивидуальные или общие из настроек) */
export function resolveCampaignTerms(c: Campaign, defaults: DefaultCampaignTerms): DefaultCampaignTerms {
  if (c.useCustomTerms) {
    return {
      deliveryMethods: c.deliveryMethods.length ? c.deliveryMethods : defaults.deliveryMethods,
      deliveryInfo: c.deliveryInfo || defaults.deliveryInfo,
      refundRules: c.refundRules || defaults.refundRules,
      estimatedDelivery: c.estimatedDelivery || defaults.estimatedDelivery,
      supplierInfo: c.supplierInfo || defaults.supplierInfo,
      paymentInstructions: c.paymentInstructions || defaults.paymentInstructions,
      faq: c.faq.length ? c.faq : defaults.faq,
    };
  }
  return {
    deliveryMethods: c.deliveryMethods.length ? c.deliveryMethods : defaults.deliveryMethods,
    deliveryInfo: c.deliveryInfo.trim() || defaults.deliveryInfo,
    refundRules: c.refundRules.trim() || defaults.refundRules,
    estimatedDelivery: c.estimatedDelivery.trim() || defaults.estimatedDelivery,
    supplierInfo: c.supplierInfo.trim() || defaults.supplierInfo,
    paymentInstructions: c.paymentInstructions.trim() || defaults.paymentInstructions,
    faq: c.faq.length ? c.faq : defaults.faq,
  };
}

/* --------------------- независимый каталог (склад) товаров --------------------- */

export async function listProducts(q?: string, categoryId?: number): Promise<Product[]> {
  const conds = [];
  if (q?.trim()) {
    const like = `%${q.trim().replace(/[%_]/g, "")}%`;
    conds.push(ilike(products.title, like));
  }
  if (categoryId) {
    conds.push(eq(products.categoryId, categoryId));
  }
  return db
    .select()
    .from(products)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(products.updatedAt), desc(products.id));
}

export async function getProductById(id: number): Promise<Product | null> {
  const [row] = await db.select().from(products).where(eq(products.id, id)).limit(1);
  return row ?? null;
}

/* ------------------------ товары внутри закупки ------------------------ */

export async function getCampaignSections(campaignId: number): Promise<CampaignSection[]> {
  return db
    .select()
    .from(campaignSections)
    .where(eq(campaignSections.campaignId, campaignId))
    .orderBy(asc(campaignSections.sortOrder), asc(campaignSections.id));
}

/** Группировка товаров по подкатегориям; товары без раздела идут в конец без заголовка */
export function groupBySection<T extends { sectionId: number | null }>(sections: CampaignSection[], items: T[]) {
  const groups: { section: CampaignSection | null; items: T[] }[] = [];
  for (const sec of sections) {
    const list = items.filter((i) => i.sectionId === sec.id);
    if (list.length) groups.push({ section: sec, items: list });
  }
  const known = new Set(sections.map((s) => s.id));
  const rest = items.filter((i) => i.sectionId == null || !known.has(i.sectionId));
  if (rest.length) groups.push({ section: null, items: rest });
  return groups;
}

export type ItemSummary = { count: number; min: number; max: number };

/** Товары каталога одной закупки. По умолчанию — только активные (видимые покупателям). */
export async function getCampaignItems(campaignId: number, opts: { all?: boolean } = {}): Promise<CampaignItem[]> {
  return db
    .select()
    .from(campaignItems)
    .where(opts.all ? eq(campaignItems.campaignId, campaignId) : and(eq(campaignItems.campaignId, campaignId), eq(campaignItems.isActive, true)))
    .orderBy(asc(campaignItems.sortOrder), asc(campaignItems.id));
}

/** Количество товаров и диапазон цен по закупкам — для карточек в каталоге */
export async function getItemSummaries(ids: number[]): Promise> {
  const map = new Map<number, ItemSummary>();
  if (!ids.length) return map;
  const rows = await db
    .select({
      id: campaignItems.campaignId,
      count: sql<number>`count(*)::int`,
      min: sql<number>`min(${campaignItems.price})::int`,
      max: sql<number>`max(${campaignItems.price})::int`,
    })
    .from(campaignItems)
    .where(and(inArray(campaignItems.campaignId, ids), eq(campaignItems.isActive, true)))
    .groupBy(campaignItems.campaignId);
  for (const r of rows) map.set(r.id, { count: r.count, min: r.min, max: r.max });
  return map;
}

/** campaigns.unit_price хранит минимальную цену каталога */
export async function syncCampaignPrice(campaignId: number) {
  const [r] = await db
    .select({ min: sql<number | null>`min(${campaignItems.price})::int` })
    .from(campaignItems)
    .where(and(eq(campaignItems.campaignId, campaignId), eq(campaignItems.isActive, true)));
  await db
    .update(campaigns)
    .set({ unitPrice: r?.min ?? 0, updatedAt: new Date() })
    .where(eq(campaigns.id, campaignId));
}

export async function getOrderLines(orderIds: number[]): Promise> {
  const map = new Map<number, OrderItem[]>();
  if (!orderIds.length) return map;
  const rows = await db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds)).orderBy(asc(orderItems.id));
  for (const r of rows) {
    const list = map.get(r.orderId) ?? [];
    list.push(r);
    map.set(r.orderId, list);
  }
  return map;
}

export function lineLabel(l: Pick<OrderItem, "title" | "variant" | "quantity">) {
  return `${l.title}${l.variant ? ` (${l.variant})` : ""} × ${l.quantity}`;
}

export function linesSummary(lines: OrderItem[] | undefined, max = 2) {
  if (!lines?.length) return "";
  const head = lines.slice(0, max).map(lineLabel).join(", ");
  return lines.length > max ? `${head} и ещё ${lines.length - max}` : head;
}

export async function backfillCatalog() {
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(7421001)`);
    await tx.execute(sql`
      insert into campaign_items (campaign_id, title, description, images, price, retail_price, variant_label, variants, sort_order)
      select c.id, c.title, '', c.images, c.unit_price, c.retail_price, c.variant_label, c.variants, 0
      from campaigns c
      where c.unit_price > 0
        and not exists (select 1 from campaign_items i where i.campaign_id = c.id)
    `);
    await tx.execute(sql`
      insert into order_items (order_id, item_id, title, variant, quantity, unit_price, total)
      select o.id,
             (select i.id from campaign_items i where i.campaign_id = o.campaign_id order by i.sort_order, i.id limit 1),
             c.title, o.variant, o.quantity, o.unit_price, o.total
      from orders o
      join campaigns c on c.id = o.campaign_id
      where not exists (select 1 from order_items oi where oi.order_id = o.id)
    `);
  });
}
