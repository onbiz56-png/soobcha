"use server";

import { and, asc, eq, ilike, inArray, isNull, ne, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  banners,
  brandCategories,
  campaignItems,
  campaignSections,
  campaigns,
  categories,
  favorites,
  orderItems,
  orders,
  products,
  settings,
  supportTickets,
  users,
  type DefaultCampaignTerms,
  type Faq,
  type Spec,
  type VariantConfig,
} from "@/db/schema";
import { requireAdmin, requireStaff } from "@/lib/auth";
import { formatCampaignTitle, getDefaultCampaignTerms, syncCampaignPrice } from "@/lib/catalog";
import { checkGoal, requestPayments, setCampaignStatus, setOrderStatus } from "@/lib/campaigns";
import {
  CAMPAIGN_STATUSES,
  DEFAULT_TERMS_KEY,
  DELIVERY_METHODS,
  MAX_PRODUCT_IMAGES,
  ORDER_STATUSES,
  type CampaignStatus,
  type OrderStatus,
} from "@/lib/constants";
import { descendantIds, MAX_CATEGORY_DEPTH, pathTo } from "@/lib/category-tree";
import { slugify } from "@/lib/format";
import { safeLocalPath } from "@/lib/redirects";
import { audit, notifyMany, notifyUser } from "@/lib/notify";
import type { ActionState } from "@/components/ActionForm";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const lines = (s: string) => s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const intOrNull = (s: string) => {
  const n = Math.round(Number(s.replace(/\s/g, "").replace(",", ".")));
  return s && Number.isFinite(n) ? n : null;
};
const weightGramsFrom = (fd: FormData) => {
  const g = intOrNull(str(fd, "weightGrams"));
  if (g != null && g >= 0) return g;
  const kg = Number(str(fd, "weightKg").replace(",", "."));
  return Number.isFinite(kg) && kg > 0 ? Math.round(kg * 1000) : 0;
};
const parseMsk = (s: string) => {
  if (!s) return null;
  const d = new Date(s.length === 16 ? `${s}:00+03:00` : s);
  return Number.isNaN(d.getTime()) ? null : d;
};

function parseSpecs(raw: string): Spec[] {
  return lines(raw).map((l) => {
    const i = l.indexOf(":");
    return i > 0 ? { name: l.slice(0, i).trim(), value: l.slice(i + 1).trim() } : { name: l, value: "" };
  });
}

function parseFaq(raw: string): Faq[] {
  return lines(raw)
    .map((l) => {
      const i = l.indexOf("|");
      return i > 0 ? { q: l.slice(0, i).trim(), a: l.slice(i + 1).trim() } : null;
    })
    .filter((x): x is Faq => !!x);
}

/** Разбор конфигураций цветов и привязанных к ним фото */
function parseVariantConfigs(fd: FormData, allImages: string[]): { variants: string[]; variantConfigs: VariantConfig[] } {
  const rawJson = str(fd, "variantConfigsJson");
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (Array.isArray(parsed)) {
        const imgSet = new Set(allImages);
        const configs: VariantConfig[] = parsed
          .map((item): VariantConfig | null => {
            const name = String(item?.name ?? "").trim();
            if (!name) return null;
            const colorHex = item?.colorHex ? String(item.colorHex).trim() : undefined;
            const images = Array.isArray(item?.images)
              ? item.images.map(String).filter((url: string) => imgSet.has(url))
              : [];
            const price = item?.price != null && Number(item.price) > 0 ? Math.round(Number(item.price)) : null;
            return { name, colorHex, images, price };
          })
          .filter((x): x is VariantConfig => x !== null);
        return {
          variants: configs.map((c) => c.name),
          variantConfigs: configs,
        };
      }
    } catch {
      // fallback на текстовое поле ниже
    }
  }
  const variants = Array.from(new Set(str(fd, "variants").split(/[\n,]/).map((v) => v.trim()).filter(Boolean)));
  return {
    variants,
    variantConfigs: variants.map((name) => ({ name, images: [] })),
  };
}

async function assertManage(campaignId: number) {
  const user = await requireStaff();
  if (user.role !== "admin") {
    const [c] = await db.select({ o: campaigns.organizerId }).from(campaigns).where(eq(campaigns.id, campaignId)).limit(1);
    if (!c || c.o !== user.id) redirect("/admin");
  }
  return user;
}

/* --------------------- общие условия закупки (п. 3) --------------------- */

export async function saveDefaultTermsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const methods = fd.getAll("deliveryMethods").map(String).filter((m) => m in DELIVERY_METHODS);
  if (!methods.length) return { error: "Выберите хотя бы один способ получения по умолчанию" };

  const terms: DefaultCampaignTerms = {
    deliveryMethods: methods,
    deliveryInfo: str(fd, "deliveryInfo"),
    refundRules: str(fd, "refundRules"),
    estimatedDelivery: str(fd, "estimatedDelivery"),
    supplierInfo: str(fd, "supplierInfo"),
    paymentInstructions: str(fd, "paymentInstructions"),
    faq: parseFaq(str(fd, "faq")),
  };

  await db
    .insert(settings)
    .values({ key: DEFAULT_TERMS_KEY, value: terms, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value: terms, updatedAt: new Date() },
    });

  await audit(user.id, "Обновлены общие условия закупок", "settings", DEFAULT_TERMS_KEY);
  revalidatePath("/", "layout");
  return { ok: "Общие условия закупок сохранены" };
}

/* ------------------------- настройки магазина ------------------------- */

export async function saveShopSettingsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const { saveShopSettings } = await import("@/lib/shop-settings");
  const commissionPercent = Number(str(fd, "commissionPercent").replace(",", "."));
  const minWeightKg = Number(str(fd, "minWeightKg").replace(",", "."));
  const deliveryDays = Number(str(fd, "deliveryDays"));
  if (!Number.isFinite(commissionPercent) || commissionPercent < 0 || commissionPercent > 50) return { error: "Комиссия должна быть от 0 до 50%" };
  if (!Number.isFinite(minWeightKg) || minWeightKg <= 0 || minWeightKg > 1000) return { error: "Минимум веса — от 0 до 1000 кг" };
  if (!Number.isFinite(deliveryDays) || deliveryDays < 0 || deliveryDays > 365) return { error: "Дней доставки — от 0 до 365" };
  await saveShopSettings({ commissionPercent, minWeightKg, deliveryDays: Math.round(deliveryDays) });
  await audit(user.id, "Обновлены настройки магазина", "settings", "shop_settings", `комиссия ${commissionPercent}%, стоп ${minWeightKg} кг, доставка ${deliveryDays} дн.`);
  revalidatePath("/", "layout");
  return { ok: "Настройки магазина сохранены" };
}

/* ------------------------------- закупки -------------------------------- */

export async function saveCampaignAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = Number(fd.get("id")) || 0;
  const user = id ? await assertManage(id) : await requireStaff();
  const intent = str(fd, "intent");
  const title = str(fd, "title");
  const goalTarget = intOrNull(str(fd, "goalTarget"));
  const endsAt = parseMsk(str(fd, "endsAt"));
  const startsAt = parseMsk(str(fd, "startsAt")) ?? new Date();
  if (title.length < 3) return { error: "Укажите название закупки" };
  if (!goalTarget || goalTarget <= 0) return { error: "Укажите целевой показатель" };
  if (!endsAt) return { error: "Укажите дату окончания сбора" };
  if (endsAt <= startsAt) return { error: "Дата окончания должна быть позже даты начала" };

  const defaultTerms = await getDefaultCampaignTerms();
  const useCustomTerms = !!fd.get("useCustomTerms");
  const formMethods = fd.getAll("deliveryMethods").map(String).filter((m) => m in DELIVERY_METHODS);
  const methods = formMethods.length ? formMethods : defaultTerms.deliveryMethods;
  if (!methods.length) return { error: "Выберите хотя бы один способ получения" };

  let campaignNumber = intOrNull(str(fd, "campaignNumber")) || 0;
  if (!campaignNumber) {
    if (id) {
      const [existing] = await db.select({ n: campaigns.campaignNumber }).from(campaigns).where(eq(campaigns.id, id)).limit(1);
      campaignNumber = existing?.n || 1;
    } else {
      const [maxRow] = await db
        .select({ maxN: sql<number | null>`max(${campaigns.campaignNumber})::int` })
        .from(campaigns)
        .where(ilike(campaigns.title, title));
      campaignNumber = (maxRow?.maxN ?? 0) + 1;
    }
  }

  let brandId: number | null = Number(fd.get("brandId")) || null;
  let brandCategoryId: number | null = Number(fd.get("brandCategoryId")) || null;
  const brandRef = str(fd, "brandRef");
  if (brandRef.startsWith("b:")) {
    brandId = Number(brandRef.slice(2)) || null;
    brandCategoryId = null;
  } else if (brandRef.startsWith("c:")) {
    const catId = Number(brandRef.slice(2)) || null;
    brandCategoryId = catId;
    if (catId) {
      const [bCat] = await db
        .select({ brandId: brandCategories.brandId })
        .from(brandCategories)
        .where(eq(brandCategories.id, catId))
        .limit(1);
      brandId = bCat?.brandId ?? null;
    } else {
      brandId = null;
    }
  } else if (fd.has("brandRef")) {
    brandId = null;
    brandCategoryId = null;
  }

  const values = {
    campaignNumber,
    title,
    brand: str(fd, "brand"),
    brandId,
    brandCategoryId,
    shortDescription: str(fd, "shortDescription"),
    description: str(fd, "description"),
    categoryId: Number(fd.get("categoryId")) || null,
    images: lines(str(fd, "images")).slice(0, MAX_PRODUCT_IMAGES),
    specs: parseSpecs(str(fd, "specs")),
    goalType: ["amount", "orders", "units", "weight"].includes(str(fd, "goalType")) ? str(fd, "goalType") : "amount",
    goalTarget,
    maxTarget: intOrNull(str(fd, "maxTarget")),
    startsAt,
    endsAt,
    closeOnGoal: !!fd.get("closeOnGoal"),
    useCustomTerms,
    deliveryMethods: methods,
    deliveryInfo: str(fd, "deliveryInfo"),
    refundRules: str(fd, "refundRules"),
    estimatedDelivery: str(fd, "estimatedDelivery"),
    supplierInfo: str(fd, "supplierInfo"),
    paymentInstructions: str(fd, "paymentInstructions"),
    faq: parseFaq(str(fd, "faq")),
    updatedAt: new Date(),
  };

  if (!id) {
    let slug = slugify(`${title}-${campaignNumber}`);
    const dup = await db.select({ id: campaigns.id }).from(campaigns).where(eq(campaigns.slug, slug)).limit(1);
    if (dup.length) slug = `${slug}-${Math.floor(Math.random() * 9000 + 1000)}`;
    const organizerId = user.role === "admin" ? Number(fd.get("organizerId")) || user.id : user.id;
    const [c] = await db.insert(campaigns).values({ ...values, unitPrice: 0, slug, organizerId, status: "draft" }).returning();
    await audit(user.id, "Создана закупка", "campaign", c.id, formatCampaignTitle(c));
    redirect(`/admin/campaigns/${c.id}?saved=1`);
  }

  const [prev] = await db.select().from(campaigns).where(eq(campaigns.id, id)).limit(1);
  const organizerId = user.role === "admin" && fd.get("organizerId") ? Number(fd.get("organizerId")) || prev.organizerId : prev.organizerId;
  await db.update(campaigns).set({ ...values, organizerId }).where(eq(campaigns.id, id));
  const changes: string[] = [];
  if (prev.endsAt.getTime() !== endsAt.getTime()) changes.push("изменён срок окончания");
  if (prev.goalTarget !== goalTarget) changes.push(`цель ${prev.goalTarget} → ${goalTarget}`);
  await audit(user.id, "Редактирование закупки", "campaign", id, changes.join("; ") || `${title}, закупка ${campaignNumber}`);
  if (intent === "publish" && prev.status === "draft") {
    if (!(await hasActiveItems(id))) return { error: "Добавьте в каталог закупки хотя бы один товар — без этого её нельзя опубликовать" };
    await setCampaignStatus(id, startsAt > new Date() ? "scheduled" : "open", user.id, "(публикация)");
  }
  await checkGoal(id, user.id);
  revalidatePath("/", "layout");
  return { ok: "Сохранено" };
}

async function hasActiveItems(campaignId: number) {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(campaignItems)
    .where(and(eq(campaignItems.campaignId, campaignId), eq(campaignItems.isActive, true)));
  return (r?.n ?? 0) > 0;
}

/** Сохранить только товары, удалить закупки/заказы и создать одну общую закупку */
export async function resetShopToSingleCampaignAction(fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  if (str(fd, "confirm") !== "DELETE_ALL") return { error: "Подтвердите удаление" };

  // 1. Сохраняем товары: склад + товары закупок без привязки к складу (дедуп по названию)
  const lib = await db.select().from(products);
  const allItems = await db.select().from(campaignItems);
  const seen = new Set<string>();
  type Keep = { title: string; description: string; categoryId: number | null; subcategoryId: number | null; images: string[]; price: number; retailPrice: number | null; weightGrams: number; variantLabel: string; variants: string[]; variantConfigs: import("@/db/schema").VariantConfig[]; productId: number | null };
  const keep: Keep[] = [];
  for (const pr of lib) {
    const k = pr.title.trim().toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    keep.push({ title: pr.title, description: pr.description, categoryId: pr.categoryId, subcategoryId: pr.subcategoryId, images: pr.images ?? [], price: pr.price, retailPrice: pr.retailPrice, weightGrams: pr.weightGrams ?? 0, variantLabel: pr.variantLabel, variants: pr.variants ?? [], variantConfigs: pr.variantConfigs ?? [], productId: pr.id });
  }
  for (const it of allItems) {
    const k = it.title.trim().toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    keep.push({ title: it.title, description: it.description, categoryId: it.categoryId, subcategoryId: it.subcategoryId, images: it.images ?? [], price: it.price, retailPrice: it.retailPrice, weightGrams: it.weightGrams ?? 0, variantLabel: it.variantLabel, variants: it.variants ?? [], variantConfigs: it.variantConfigs ?? [], productId: it.productId });
  }
  if (!keep.length) return { error: "Товаров не найдено — нечего сохранять. Сначала добавьте товары." };

  const defaults = await getDefaultCampaignTerms();
  const { getShopSettings } = await import("@/lib/shop-settings");
  const shop = await getShopSettings();
  const now = new Date();

  await db.transaction(async (tx) => {
    // 2. Удаляем заказы/избранное/закупки (каскад снесёт позиции и товары закупок)
    await tx.delete(favorites);
    await tx.delete(orderItems);
    await tx.delete(orders);
    await tx.delete(campaigns);

    // 3. Одна общая закупка со стопом по весу
    const minPrice = Math.min(...keep.map((k) => k.price));
    const [c] = await tx
      .insert(campaigns)
      .values({
        campaignNumber: 1,
        slug: "obschaya-zakupka",
        title: "Общая закупка",
        brand: "",
        shortDescription: "Одна общая закупка на весь магазин. Стоп — при наборе веса.",
        description: "Одна общая закупка на весь магазин. Стоп — при наборе веса, доставка до организатора — через 35 дней после стопа.",
        images: keep[0]?.images?.slice(0, 1) ?? [],
        unitPrice: minPrice,
        goalType: "weight",
        goalTarget: Math.round(shop.minWeightKg * 1000),
        startsAt: now,
        endsAt: new Date(now.getTime() + 30 * 86400000),
        status: "open",
        deliveryMethods: defaults.deliveryMethods,
        organizerId: user.id,
      })
      .returning({ id: campaigns.id });

    // 4. Возвращаем товары в общую закупку
    let sort = 0;
    for (const k of keep) {
      await tx.insert(campaignItems).values({
        campaignId: c.id,
        productId: k.productId,
        title: k.title,
        description: k.description,
        categoryId: k.categoryId,
        subcategoryId: k.subcategoryId,
        images: k.images.slice(0, MAX_PRODUCT_IMAGES),
        price: k.price,
        retailPrice: k.retailPrice,
        weightGrams: k.weightGrams,
        variantLabel: k.variantLabel,
        variants: k.variants,
        variantConfigs: k.variantConfigs,
        sortOrder: sort,
        isActive: true,
      });
      sort += 10;
    }
  });

  await audit(user.id, "Сброс магазина: сохранены только товары", "campaign", "reset", `Товаров сохранено: ${keep.length}, создана одна общая закупка`);
  revalidatePath("/", "layout");
  return { ok: `Готово: сохранено товаров ${keep.length}, создана одна общая закупка (стоп ${shop.minWeightKg} кг).` };
}

/** Удаление закупки целиком */
export async function deleteCampaignAction(fd: FormData) {
  const id = Number(fd.get("id"));
  if (!id) return;
  const user = await assertManage(id);
  const redirectTo = str(fd, "redirectTo");

  const [c] = await db.select().from(campaigns).where(eq(campaigns.id, id)).limit(1);
  if (!c) return;

  const fullTitle = formatCampaignTitle(c);
  await db.delete(campaigns).where(eq(campaigns.id, id));
  await audit(user.id, "Удалена закупка", "campaign", id, fullTitle);
  revalidatePath("/", "layout");

  if (redirectTo) {
    redirect(safeLocalPath(redirectTo, "/admin/campaigns"));
  }
}

/* --------------- склад отдельных товаров и сборка закупки (п. 4) --------------- */

/** Активная закупка магазина (первая открытая/запланированная, не в архиве) */
async function getActiveCampaignId(): Promise<number | null> {
  const [row] = await db
    .select({ id: campaigns.id })
    .from(campaigns)
    .where(and(inArray(campaigns.status, ["open", "goal_reached", "scheduled"]), isNull(campaigns.archivedAt)))
    .orderBy(asc(campaigns.id))
    .limit(1);
  return row?.id ?? null;
}

/** Добавить товар склада в активную закупку, если его там ещё нет */
/** Создать общую закупку, если активной нет (магазин не должен оставаться пустым) */
async function ensureActiveCampaign(): Promise<number> {
  const existing = await getActiveCampaignId();
  if (existing) return existing;
  const defaults = await getDefaultCampaignTerms();
  const { getShopSettings } = await import("@/lib/shop-settings");
  const shop = await getShopSettings();
  const [owner] = await db.select({ id: users.id }).from(users).orderBy(asc(users.id)).limit(1);
  const now = new Date();
  const base = "obschaya-zakupka";
  const [taken] = await db.select({ id: campaigns.id }).from(campaigns).where(eq(campaigns.slug, base)).limit(1);
  const slug = taken ? `${base}-${Date.now().toString(36)}` : base;
  const [created] = await db
    .insert(campaigns)
    .values({
      campaignNumber: 1,
      slug,
      title: "Общая закупка",
      brand: "",
      shortDescription: "Одна общая закупка на весь магазин. Стоп — при наборе веса.",
      description: "Одна общая закупка на весь магазин. Стоп — при наборе веса, доставка до организатора — через 35 дней после стопа.",
      images: [],
      unitPrice: 0,
      goalType: "weight",
      goalTarget: Math.round(shop.minWeightKg * 1000),
      startsAt: now,
      endsAt: new Date(now.getTime() + 365 * 86400000),
      status: "open",
      deliveryMethods: defaults.deliveryMethods,
      organizerId: owner?.id ?? null,
    })
    .returning({ id: campaigns.id });
  return created.id;
}

async function ensureProductInActiveCampaign(productId: number) {
  const campaignId = await ensureActiveCampaign();
  const [prod] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
  if (!prod || !prod.isActive) return false;
  const [existing] = await db
    .select({ id: campaignItems.id })
    .from(campaignItems)
    .where(and(eq(campaignItems.campaignId, campaignId), eq(campaignItems.productId, productId)))
    .limit(1);
  if (existing) return false;
  const [maxSortRow] = await db
    .select({ maxS: sql<number | null>`max(${campaignItems.sortOrder})::int` })
    .from(campaignItems)
    .where(eq(campaignItems.campaignId, campaignId));
  await db.insert(campaignItems).values({
    campaignId,
    productId: prod.id,
    categoryId: prod.categoryId,
    subcategoryId: prod.subcategoryId,
    title: prod.title,
    description: prod.description,
    images: (prod.images ?? []).slice(0, MAX_PRODUCT_IMAGES),
    price: prod.price,
    retailPrice: prod.retailPrice,
    weightGrams: prod.weightGrams ?? 0,
    variantLabel: prod.variantLabel,
    variants: prod.variants,
    variantConfigs: prod.variantConfigs,
    sortOrder: (maxSortRow?.maxS ?? -10) + 10,
    isActive: true,
  });
  await syncCampaignPrice(campaignId);
  return true;
}

/** Обёртка для <ActionForm>: клиентский компонент требует сигнатуру (state, formData) */
export async function syncWarehouseFormAction(_: ActionState, _fd: FormData): Promise<ActionState> {
  return syncWarehouseToActiveCampaignAction();
}

/** Показать все товары склада в каталоге (добавить «сирот» в активную закупку) */
export async function syncWarehouseToActiveCampaignAction(): Promise<ActionState> {
  const user = await requireAdmin();
  const campaignId = await ensureActiveCampaign();
  const all = await db.select().from(products).where(eq(products.isActive, true));
  const linked = await db
    .select({ productId: campaignItems.productId })
    .from(campaignItems)
    .where(eq(campaignItems.campaignId, campaignId));
  const linkedIds = new Set(linked.map((r) => r.productId).filter((id): id is number => id != null));
  const orphans = all.filter((pr) => !linkedIds.has(pr.id));
  if (!orphans.length) return { ok: "Все товары склада уже в каталоге." };
  const [maxSortRow] = await db
    .select({ maxS: sql<number | null>`max(${campaignItems.sortOrder})::int` })
    .from(campaignItems)
    .where(eq(campaignItems.campaignId, campaignId));
  let nextSort = (maxSortRow?.maxS ?? -10) + 10;
  for (const pr of orphans) {
    await db.insert(campaignItems).values({
      campaignId,
      productId: pr.id,
      categoryId: pr.categoryId,
      subcategoryId: pr.subcategoryId,
      title: pr.title,
      description: pr.description,
      images: (pr.images ?? []).slice(0, MAX_PRODUCT_IMAGES),
      price: pr.price,
      retailPrice: pr.retailPrice,
      weightGrams: pr.weightGrams ?? 0,
      variantLabel: pr.variantLabel,
      variants: pr.variants,
      variantConfigs: pr.variantConfigs,
      sortOrder: nextSort,
      isActive: true,
    });
    nextSort += 10;
  }
  await syncCampaignPrice(campaignId);
  await audit(user.id, "Товары склада показаны в каталоге", "campaign", campaignId, `Добавлено товаров: ${orphans.length}`);
  revalidatePath("/", "layout");
  return { ok: `В каталог добавлено товаров: ${orphans.length}.` };
}

export async function saveProductAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const id = Number(fd.get("id")) || 0;
  const title = str(fd, "title");
  const price = intOrNull(str(fd, "price"));
  const retailPrice = intOrNull(str(fd, "retailPrice"));
  if (title.length < 2) return { error: "Укажите название товара" };
  if (!price || price <= 0) return { error: "Укажите цену товара" };
  if (retailPrice != null && retailPrice <= 0) return { error: "Розничная цена должна быть больше нуля" };

  const images = lines(str(fd, "images")).slice(0, MAX_PRODUCT_IMAGES);
  const { variants, variantConfigs } = parseVariantConfigs(fd, images);

  const values = {
    title,
    description: str(fd, "description"),
    categoryId: Number(fd.get("categoryId")) || null,
    subcategoryId: Number(fd.get("subcategoryId")) || null,
    images,
    price,
    retailPrice,
    weightGrams: weightGramsFrom(fd),
    variantLabel: str(fd, "variantLabel") || "Цвет",
    variants,
    variantConfigs,
    isActive: fd.has("isActive") ? !!fd.get("isActive") : true,
    updatedAt: new Date(),
  };

  if (id) {
    await db.update(products).set(values).where(eq(products.id, id));
    await db
      .update(campaignItems)
      .set({
        title: values.title,
        description: values.description,
        categoryId: values.categoryId,
        subcategoryId: values.subcategoryId,
        images: values.images,
        price: values.price,
        retailPrice: values.retailPrice,
        weightGrams: values.weightGrams,
        variantLabel: values.variantLabel,
        variants: values.variants,
        variantConfigs: values.variantConfigs,
      })
      .where(eq(campaignItems.productId, id));
    // Если товар был создан до авто-добавления — подтянуть в активную закупку
    await ensureProductInActiveCampaign(id);
  } else {
    const [ins] = await db.insert(products).values(values).returning({ id: products.id });
    // Новый товар сразу показываем в каталоге (активная закупка)
    if (ins) await ensureProductInActiveCampaign(ins.id);
  }

  await audit(user.id, id ? "Изменён товар в каталоге" : "Создан товар в каталоге", "product", id || title, `${title}, ${price} ₽`);
  revalidatePath("/", "layout");
  return { ok: id ? "Товар сохранён" : "Товар создан в каталоге" };
}

export async function deleteProductAction(fd: FormData) {
  const user = await requireAdmin();
  const id = Number(fd.get("id"));
  if (!id) return;
  const del = await db.delete(products).where(eq(products.id, id)).returning({ title: products.title });
  if (del.length) {
    await audit(user.id, "Удалён товар из каталога", "product", id, del[0].title);
  }
  revalidatePath("/", "layout");
}

/** Массовое добавление готовых товаров со склада в конкретную закупку */
export async function addProductsToCampaignAction(campaignId: number, productIds: number[], sectionId?: number | null) {
  const user = await assertManage(campaignId);
  if (!productIds.length) return { error: "Выберите хотя бы один товар" };

  // Проверяем, какие товары со склада уже добавлены в эту закупку
  const existingItems = await db
    .select({ productId: campaignItems.productId })
    .from(campaignItems)
    .where(eq(campaignItems.campaignId, campaignId));
  const existingProductIds = new Set(existingItems.map((i) => i.productId).filter((id): id is number => id != null));

  const uniqueNewIds = Array.from(new Set(productIds)).filter((pid) => !existingProductIds.has(pid));
  if (!uniqueNewIds.length) {
    return { error: "Выбранные товары уже добавлены в эту закупку" };
  }

  const selected = await db.select().from(products).where(inArray(products.id, uniqueNewIds));
  if (!selected.length) return { error: "Товары не найдены" };

  const [maxSortRow] = await db
    .select({ maxS: sql<number | null>`max(${campaignItems.sortOrder})::int` })
    .from(campaignItems)
    .where(eq(campaignItems.campaignId, campaignId));
  let nextSort = (maxSortRow?.maxS ?? -10) + 10;

  for (const p of selected) {
    await db.insert(campaignItems).values({
      campaignId,
      productId: p.id,
      sectionId: sectionId || null,
      categoryId: p.categoryId,
      subcategoryId: p.subcategoryId,
      title: p.title,
      description: p.description,
      images: p.images.slice(0, MAX_PRODUCT_IMAGES),
      price: p.price,
      retailPrice: p.retailPrice,
      weightGrams: p.weightGrams ?? 0,
      variantLabel: p.variantLabel,
      variants: p.variants,
      variantConfigs: p.variantConfigs,
      sortOrder: nextSort,
      isActive: true,
    });
    nextSort += 10;
  }

  const skipped = productIds.length - selected.length;
  await syncCampaignPrice(campaignId);
  await audit(user.id, "Добавлены товары из каталога в закупку", "campaign", campaignId, `Добавлено товаров: ${selected.length}`);
  revalidatePath("/", "layout");
  return {
    ok:
      skipped > 0
        ? `Добавлено товаров: ${selected.length} (пропущено уже добавленных: ${skipped})`
        : `Добавлено товаров: ${selected.length}`,
  };
}

/* ------------------------- каталог товаров закупки ------------------------- */

export async function saveItemAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const campaignId = Number(fd.get("campaignId")) || 0;
  const id = Number(fd.get("id")) || 0;
  if (!campaignId) return { error: "Закупка не найдена" };
  const user = await assertManage(campaignId);
  const title = str(fd, "title");
  const price = intOrNull(str(fd, "price"));
  const retailPrice = intOrNull(str(fd, "retailPrice"));
  if (title.length < 2) return { error: "Укажите название товара" };
  if (!price || price <= 0) return { error: "Укажите цену товара" };
  if (retailPrice != null && retailPrice <= 0) return { error: "Розничная цена должна быть больше нуля" };

  const images = lines(str(fd, "images")).slice(0, MAX_PRODUCT_IMAGES);
  const { variants, variantConfigs } = parseVariantConfigs(fd, images);

  let sectionId: number | null = Number(fd.get("sectionId")) || null;
  if (sectionId) {
    const [sec] = await db
      .select({ id: campaignSections.id })
      .from(campaignSections)
      .where(and(eq(campaignSections.id, sectionId), eq(campaignSections.campaignId, campaignId)))
      .limit(1);
    if (!sec) sectionId = null;
  }

  const categoryId = Number(fd.get("categoryId")) || null;
  const subcategoryId = Number(fd.get("subcategoryId")) || null;
  const saveToLibrary = !!fd.get("saveToLibrary");

  const values = {
    sectionId,
    categoryId,
    subcategoryId,
    title,
    description: str(fd, "description"),
    images,
    price,
    retailPrice,
    weightGrams: weightGramsFrom(fd),
    variantLabel: str(fd, "variantLabel") || "Цвет",
    variants,
    variantConfigs,
    sortOrder: Number(fd.get("sortOrder")) || 0,
    isActive: !!fd.get("isActive"),
  };

  if (id) {
    const upd = await db
      .update(campaignItems)
      .set(values)
      .where(and(eq(campaignItems.id, id), eq(campaignItems.campaignId, campaignId)))
      .returning({ id: campaignItems.id, productId: campaignItems.productId });
    if (!upd.length) return { error: "Товар не найден" };

    if (upd[0].productId && user.role === "admin") {
      await db
        .update(products)
        .set({
          title: values.title,
          description: values.description,
          categoryId: values.categoryId,
          subcategoryId: values.subcategoryId,
          images: values.images,
          price: values.price,
          retailPrice: values.retailPrice,
          weightGrams: values.weightGrams,
          variantLabel: values.variantLabel,
          variants: values.variants,
          variantConfigs: values.variantConfigs,
          updatedAt: new Date(),
        })
        .where(eq(products.id, upd[0].productId));
    }
  } else {
    let productId: number | null = Number(fd.get("productId")) || null;
    if (productId) {
      const [dupProd] = await db
        .select({ id: campaignItems.id })
        .from(campaignItems)
        .where(and(eq(campaignItems.campaignId, campaignId), eq(campaignItems.productId, productId)))
        .limit(1);
      if (dupProd) return { error: "Этот товар уже добавлен в закупку" };
    } else {
      const [dupTitle] = await db
        .select({ id: campaignItems.id })
        .from(campaignItems)
        .where(and(eq(campaignItems.campaignId, campaignId), ilike(campaignItems.title, title)))
        .limit(1);
      if (dupTitle) return { error: "Товар с таким названием уже добавлен в эту закупку" };
    }

    if (!productId && user.role === "admin" && (saveToLibrary || !fd.has("skipLibrary"))) {
      const [createdProd] = await db
        .insert(products)
        .values({
          title: values.title,
          description: values.description,
          categoryId: values.categoryId,
          subcategoryId: values.subcategoryId,
          images: values.images,
          price: values.price,
          retailPrice: values.retailPrice,
          weightGrams: values.weightGrams,
          variantLabel: values.variantLabel,
          variants: values.variants,
          variantConfigs: values.variantConfigs,
        })
        .returning({ id: products.id });
      productId = createdProd?.id ?? null;
    }
    await db.insert(campaignItems).values({ ...values, campaignId, productId });
  }

  await syncCampaignPrice(campaignId);
  await audit(user.id, id ? "Изменён товар закупки" : "Добавлен товар в закупку", "campaign", campaignId, `${title}, ${price} ₽`);
  revalidatePath("/", "layout");
  return { ok: id ? "Товар сохранён" : "Товар добавлен" };
}

/** П. 2: Изменение порядка карточек товаров бегунком (drag-and-drop) */
export async function reorderCampaignItemsAction(campaignId: number, orderedIds: number[]) {
  const user = await assertManage(campaignId);
  if (!orderedIds.length) return;
  await db.transaction(async (tx) => {
    for (let i = 0; i < orderedIds.length; i++) {
      await tx
        .update(campaignItems)
        .set({ sortOrder: (i + 1) * 10 })
        .where(and(eq(campaignItems.id, orderedIds[i]), eq(campaignItems.campaignId, campaignId)));
    }
  });
  await audit(user.id, "Изменён порядок товаров", "campaign", campaignId);
  revalidatePath("/", "layout");
}

export async function saveSectionAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const campaignId = Number(fd.get("campaignId")) || 0;
  const id = Number(fd.get("id")) || 0;
  if (!campaignId) return { error: "Закупка не найдена" };
  const user = await assertManage(campaignId);
  const name = str(fd, "name");
  if (name.length < 2) return { error: "Укажите название подкатегории" };
  const sortOrder = Number(fd.get("sortOrder")) || 0;
  if (id) {
    const upd = await db
      .update(campaignSections)
      .set({ name, sortOrder })
      .where(and(eq(campaignSections.id, id), eq(campaignSections.campaignId, campaignId)))
      .returning({ id: campaignSections.id });
    if (!upd.length) return { error: "Подкатегория не найдена" };
  } else {
    await db.insert(campaignSections).values({ campaignId, name, sortOrder });
  }
  await audit(user.id, id ? "Изменена подкатегория" : "Добавлена подкатегория", "campaign", campaignId, name);
  revalidatePath("/", "layout");
  return { ok: id ? "Сохранено" : "Подкатегория добавлена" };
}

export async function deleteSectionAction(fd: FormData) {
  const campaignId = Number(fd.get("campaignId"));
  const id = Number(fd.get("id"));
  const user = await assertManage(campaignId);
  const del = await db
    .delete(campaignSections)
    .where(and(eq(campaignSections.id, id), eq(campaignSections.campaignId, campaignId)))
    .returning({ name: campaignSections.name });
  if (!del.length) return;
  await audit(user.id, "Удалена подкатегория", "campaign", campaignId, del[0].name);
  revalidatePath("/", "layout");
}

export async function deleteItemAction(fd: FormData) {
  const campaignId = Number(fd.get("campaignId"));
  const id = Number(fd.get("id"));
  const user = await assertManage(campaignId);
  const del = await db
    .delete(campaignItems)
    .where(and(eq(campaignItems.id, id), eq(campaignItems.campaignId, campaignId)))
    .returning({ title: campaignItems.title });
  if (!del.length) return;
  await syncCampaignPrice(campaignId);
  await audit(user.id, "Удалён товар закупки", "campaign", campaignId, del[0].title);
  revalidatePath("/", "layout");
}

export async function changeCampaignStatusAction(fd: FormData) {
  const id = Number(fd.get("id"));
  const user = await assertManage(id);
  const status = str(fd, "status") as CampaignStatus;
  if (!(status in CAMPAIGN_STATUSES)) return;
  if (["scheduled", "open"].includes(status) && !(await hasActiveItems(id))) return;
  await setCampaignStatus(id, status, user.id);
  revalidatePath("/", "layout");
}

export async function extendCampaignAction(fd: FormData) {
  const id = Number(fd.get("id"));
  const user = await assertManage(id);
  const endsAt = parseMsk(str(fd, "endsAt"));
  const [c] = await db.select().from(campaigns).where(eq(campaigns.id, id)).limit(1);
  if (!c || !endsAt || endsAt <= new Date()) return;
  await db
    .update(campaigns)
    .set({ endsAt, extensionCount: c.extensionCount + 1, status: c.status === "goal_reached" ? c.status : "open", updatedAt: new Date() })
    .where(eq(campaigns.id, id));
  await audit(user.id, "Продление срока", "campaign", id, `${c.endsAt.toISOString()} → ${endsAt.toISOString()}`);
  const parts = await db.select({ u: orders.userId }).from(orders).where(eq(orders.campaignId, id));
  await notifyMany(
    parts.map((p) => p.u),
    {
      title: `Срок закупки «${formatCampaignTitle(c)}» продлён`,
      body: `Новая дата окончания сбора: ${endsAt.toLocaleString("ru-RU", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Moscow" })} (МСК).`,
      link: `/campaigns/${c.slug}`,
    },
  );
  revalidatePath("/", "layout");
}

export async function closeCampaignAction(fd: FormData) {
  const id = Number(fd.get("id"));
  const user = await assertManage(id);
  await setCampaignStatus(id, "cancelled", user.id, "(цель не набрана / закрыта организатором)");
  revalidatePath("/", "layout");
}

export async function archiveCampaignAction(fd: FormData) {
  const id = Number(fd.get("id"));
  const user = await assertManage(id);
  const restore = !!fd.get("restore");
  await db.update(campaigns).set({ archivedAt: restore ? null : new Date() }).where(eq(campaigns.id, id));
  await audit(user.id, restore ? "Закупка возвращена из архива" : "Закупка в архиве", "campaign", id);
  revalidatePath("/", "layout");
}

export async function requestPaymentsAction(fd: FormData) {
  const id = Number(fd.get("id"));
  const user = await assertManage(id);
  await requestPayments(id, user.id);
  revalidatePath("/", "layout");
}

/* -------------------------------- заказы -------------------------------- */

export async function changeOrderStatusAction(fd: FormData) {
  const user = await requireStaff();
  const orderId = Number(fd.get("id"));
  const status = str(fd, "status") as OrderStatus;
  if (!(status in ORDER_STATUSES)) return;
  const [o] = await db.select({ campaignId: orders.campaignId }).from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!o) return;
  await assertManage(o.campaignId);
  await setOrderStatus(orderId, status, user.id);
  revalidatePath("/", "layout");
}

/* ----------------------- категории, баннеры, пользователи ----------------------- */

export async function quickCreateCategoryAction(nameRaw: string, parentIdRaw: number | null) {
  const user = await requireAdmin();
  const name = nameRaw.trim();
  if (name.length < 2) return { error: "Укажите название (минимум 2 символа)" };
  const parentId = parentIdRaw && parentIdRaw > 0 ? parentIdRaw : null;

  const all = await db.select().from(categories);
  if (parentId) {
    if (!all.some((c) => c.id === parentId)) return { error: "Родительская категория не найдена" };
    if (pathTo(all, parentId).length >= MAX_CATEGORY_DEPTH) return { error: `Не больше ${MAX_CATEGORY_DEPTH} уровней вложенности` };
  }

  const normalized = name.toLowerCase();
  const existing = all.find(
    (c) => (c.parentId ?? null) === parentId && c.name.trim().toLowerCase() === normalized,
  );
  if (existing) {
    return { category: existing, existed: true };
  }

  let slug = slugify(name) || "category";
  const dup = all.some((c) => c.slug === slug);
  if (dup) slug += `-${Math.floor(Math.random() * 900 + 100)}`;

  const [created] = await db
    .insert(categories)
    .values({ name, slug, parentId, sortOrder: 0 })
    .returning();

  await audit(user.id, parentId ? "Создана подкатегория из товара" : "Создана категория из товара", "category", created.id, name);
  revalidatePath("/", "layout");
  return { category: created, existed: false };
}

export async function saveCategoryAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const id = Number(fd.get("id")) || 0;
  const name = str(fd, "name");
  if (name.length < 2) return { error: "Укажите название" };

  const parentId = Number(fd.get("parentId")) || null;
  const all = await db.select().from(categories);
  if (parentId) {
    if (!all.some((c) => c.id === parentId)) return { error: "Родительская категория не найдена" };
    if (id && descendantIds(all, id).includes(parentId)) return { error: "Нельзя поместить категорию внутрь самой себя или своей подкатегории" };
    if (pathTo(all, parentId).length >= MAX_CATEGORY_DEPTH) return { error: `Не больше ${MAX_CATEGORY_DEPTH} уровней вложенности` };
  }

  const sortOrder = Number(fd.get("sortOrder")) || 0;
  const values = { name, description: str(fd, "description"), image: str(fd, "image"), sortOrder, parentId };
  let made = 0;
  if (id) {
    const duplicate = all.find(
      (c) => c.id !== id && (c.parentId ?? null) === parentId && c.name.trim().toLowerCase() === name.toLowerCase(),
    );
    if (duplicate) return { error: "Категория с таким названием уже существует на этом уровне" };
    await db.update(categories).set(values).where(eq(categories.id, id));
  } else {
    const names = fd.get("multi")
      ? Array.from(new Set(name.split(/[\n,;]/).map((n) => n.trim()).filter((n) => n.length >= 2)))
      : [name];
    if (!names.length) return { error: "Укажите название" };
    for (const [i, n] of names.entries()) {
      const exists = all.some(
        (c) => (c.parentId ?? null) === parentId && c.name.trim().toLowerCase() === n.toLowerCase(),
      );
      if (exists) continue;
      let slug = slugify(n) || "category";
      const dup = await db.select().from(categories).where(eq(categories.slug, slug)).limit(1);
      if (dup.length) slug += `-${Math.floor(Math.random() * 900 + 100)}`;
      await db.insert(categories).values({ ...values, name: n, slug, sortOrder: sortOrder + i * 10 });
      made++;
    }
  }
  await audit(user.id, id ? "Изменена категория" : parentId ? "Создана подкатегория" : "Создана категория", "category", id || name, name);
  revalidatePath("/", "layout");
  return { ok: id ? "Сохранено" : made > 1 ? `Создано: ${made}` : made === 0 ? "Такая категория уже существует" : "Создано" };
}

export async function deleteCategoryAction(fd: FormData) {
  const user = await requireAdmin();
  const id = Number(fd.get("id"));
  const [cat] = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
  if (!cat) return;
  await db.update(categories).set({ parentId: cat.parentId }).where(eq(categories.parentId, id));
  await db.update(campaigns).set({ categoryId: cat.parentId }).where(eq(campaigns.categoryId, id));
  await db.delete(categories).where(eq(categories.id, id));
  await audit(user.id, "Удалена категория", "category", id, cat.name);
  revalidatePath("/", "layout");
}

export async function saveBannerAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const id = Number(fd.get("id")) || 0;
  const title = str(fd, "title");
  const imageDesktop = str(fd, "imageDesktop");
  const imageMobile = str(fd, "imageMobile");
  if (!title) return { error: "Укажите заголовок" };
  if (!imageDesktop || !imageMobile) return { error: "Нужны изображения для компьютера и телефона" };
  const link = str(fd, "linkUrl") || "/catalog";
  const values = {
    title,
    subtitle: str(fd, "subtitle"),
    buttonText: str(fd, "buttonText") || "Смотреть закупки",
    linkUrl: link,
    imageDesktop,
    imageMobile,
    isActive: !!fd.get("isActive"),
    sortOrder: Number(fd.get("sortOrder")) || 0,
  };
  if (id) await db.update(banners).set(values).where(eq(banners.id, id));
  else await db.insert(banners).values(values);
  await audit(user.id, id ? "Изменён баннер" : "Создан баннер", "banner", id || title, title);
  revalidatePath("/", "layout");
  return { ok: "Баннер сохранён" };
}

export async function deleteBannerAction(fd: FormData) {
  const user = await requireAdmin();
  const id = Number(fd.get("id"));
  await db.delete(banners).where(eq(banners.id, id));
  await audit(user.id, "Удалён баннер", "banner", id);
  revalidatePath("/", "layout");
}

export async function setUserRoleAction(fd: FormData) {
  const user = await requireAdmin();
  const id = Number(fd.get("id"));
  const role = str(fd, "role");
  if (!["buyer", "organizer", "admin"].includes(role) || id === user.id) return;
  await db.update(users).set({ role }).where(eq(users.id, id));
  await audit(user.id, "Изменена роль пользователя", "user", id, role);
  revalidatePath("/admin/users");
}

/* ------------------------ рассылки и поддержка ------------------------ */

export async function broadcastAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const title = str(fd, "title");
  const body = str(fd, "body");
  const kind = str(fd, "kind") === "marketing" ? "marketing" : "order";
  const audience = str(fd, "audience");
  if (title.length < 3) return { error: "Укажите заголовок" };
  let ids: number[] = [];
  if (audience.startsWith("campaign:")) {
    const cid = Number(audience.slice(9));
    ids = (await db.select({ u: orders.userId }).from(orders).where(and(eq(orders.campaignId, cid), ne(orders.status, "cancelled")))).map((r) => r.u);
  } else {
    ids = (await db.select({ id: users.id }).from(users).where(inArray(users.role, ["buyer", "organizer", "admin"]))).map((r) => r.id);
  }
  await notifyMany(ids, { title, body, kind });
  await audit(user.id, "Рассылка", "notification", audience, `${title} (${new Set(ids).size} получателей)`);
  return { ok: `Отправлено получателям: ${new Set(ids).size}` };
}

export async function replyTicketAction(fd: FormData) {
  const user = await requireAdmin();
  const id = Number(fd.get("id"));
  const reply = str(fd, "reply");
  if (!reply) return;
  const [t] = await db.update(supportTickets).set({ reply, status: "closed" }).where(eq(supportTickets.id, id)).returning();
  if (t) await notifyUser(t.userId, { title: `Ответ на обращение «${t.subject}»`, body: reply, link: "/account/support" });
  await audit(user.id, "Ответ в поддержку", "ticket", id);
  revalidatePath("/admin/support");
}
