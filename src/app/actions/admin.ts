"use server";

import { and, eq, ne, inArray, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { banners, brandCategories, brands, campaignItems, campaignSections, campaigns, categories, orders, supportTickets, users, type Faq, type Spec } from "@/db/schema";
import { requireAdmin, requireStaff } from "@/lib/auth";
import { syncCampaignPrice } from "@/lib/catalog";
import { checkGoal, requestPayments, setCampaignStatus, setOrderStatus } from "@/lib/campaigns";
import { CAMPAIGN_STATUSES, DELIVERY_METHODS, ORDER_STATUSES, type CampaignStatus, type OrderStatus } from "@/lib/constants";
import { descendantIds, MAX_CATEGORY_DEPTH, pathTo } from "@/lib/category-tree";
import { slugify } from "@/lib/format";
import { audit, notifyMany, notifyUser } from "@/lib/notify";
import type { ActionState } from "@/components/ActionForm";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const lines = (s: string) => s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const intOrNull = (s: string) => {
  const n = Math.round(Number(s.replace(/\s/g, "").replace(",", ".")));
  return s && Number.isFinite(n) ? n : null;
};
const parseMsk = (s: string) => {
  if (!s) return null;
  const d = new Date(s.length === 16 ? `${s}:00+03:00` : s);
  return Number.isNaN(d.getTime()) ? null : d;
};

async function assertManage(campaignId: number) {
  const user = await requireStaff();
  if (user.role !== "admin") {
    const [c] = await db.select({ o: campaigns.organizerId }).from(campaigns).where(eq(campaigns.id, campaignId)).limit(1);
    if (!c || c.o !== user.id) redirect("/admin");
  }
  return user;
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

  const specs: Spec[] = lines(str(fd, "specs"))
    .map((l) => {
      const i = l.indexOf(":");
      return i > 0 ? { name: l.slice(0, i).trim(), value: l.slice(i + 1).trim() } : { name: l, value: "" };
    });
  const faq: Faq[] = lines(str(fd, "faq"))
    .map((l) => {
      const i = l.indexOf("|");
      return i > 0 ? { q: l.slice(0, i).trim(), a: l.slice(i + 1).trim() } : null;
    })
    .filter((x): x is Faq => !!x);
  const methods = fd.getAll("deliveryMethods").map(String).filter((m) => m in DELIVERY_METHODS);
  if (!methods.length) return { error: "Выберите хотя бы один способ получения" };

  // привязка к разделу «Бренды»: "b:ID" — бренд, "c:ID" — категория бренда
  const ref = str(fd, "brandRef");
  let brandId: number | null = null;
  let brandCategoryId: number | null = null;
  let brandName = "";
  if (ref.startsWith("c:")) {
    const [bc] = await db.select().from(brandCategories).where(eq(brandCategories.id, Number(ref.slice(2)) || 0)).limit(1);
    if (bc) {
      brandCategoryId = bc.id;
      brandId = bc.brandId;
    }
  } else if (ref.startsWith("b:")) {
    brandId = Number(ref.slice(2)) || null;
  }
  if (brandId) {
    const [b] = await db.select({ id: brands.id, name: brands.name }).from(brands).where(eq(brands.id, brandId)).limit(1);
    if (b) brandName = b.name;
    else {
      brandId = null;
      brandCategoryId = null;
    }
  }

  const values = {
    title,
    brand: str(fd, "brand") || brandName,
    brandId,
    brandCategoryId,
    shortDescription: str(fd, "shortDescription"),
    description: str(fd, "description"),
    categoryId: Number(fd.get("categoryId")) || null,
    images: lines(str(fd, "images")).slice(0, 9),
    specs,
    goalType: ["amount", "orders", "units"].includes(str(fd, "goalType")) ? str(fd, "goalType") : "amount",
    goalTarget,
    maxTarget: intOrNull(str(fd, "maxTarget")),
    startsAt,
    endsAt,
    closeOnGoal: !!fd.get("closeOnGoal"),
    deliveryMethods: methods,
    deliveryInfo: str(fd, "deliveryInfo"),
    refundRules: str(fd, "refundRules"),
    estimatedDelivery: str(fd, "estimatedDelivery"),
    supplierInfo: str(fd, "supplierInfo"),
    paymentInstructions: str(fd, "paymentInstructions"),
    faq,
    updatedAt: new Date(),
  };

  if (!id) {
    let slug = slugify(title);
    const dup = await db.select({ id: campaigns.id }).from(campaigns).where(eq(campaigns.slug, slug)).limit(1);
    if (dup.length) slug = `${slug}-${Math.floor(Math.random() * 9000 + 1000)}`;
    const organizerId = user.role === "admin" ? Number(fd.get("organizerId")) || user.id : user.id;
    // новая закупка всегда создаётся черновиком: сначала нужно наполнить её каталог товарами
    const [c] = await db.insert(campaigns).values({ ...values, unitPrice: 0, slug, organizerId, status: "draft" }).returning();
    await audit(user.id, "Создана закупка", "campaign", c.id, title);
    redirect(`/admin/campaigns/${c.id}?saved=1`);
  }

  const [prev] = await db.select().from(campaigns).where(eq(campaigns.id, id)).limit(1);
  const organizerId = user.role === "admin" && fd.get("organizerId") ? Number(fd.get("organizerId")) || prev.organizerId : prev.organizerId;
  await db.update(campaigns).set({ ...values, organizerId }).where(eq(campaigns.id, id));
  const changes: string[] = [];
  if (prev.endsAt.getTime() !== endsAt.getTime()) changes.push("изменён срок окончания");
  if (prev.goalTarget !== goalTarget) changes.push(`цель ${prev.goalTarget} → ${goalTarget}`);
  await audit(user.id, "Редактирование закупки", "campaign", id, changes.join("; ") || title);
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
  const variants = Array.from(new Set(str(fd, "variants").split(/[\n,]/).map((v) => v.trim()).filter(Boolean)));
  let sectionId: number | null = Number(fd.get("sectionId")) || null;
  if (sectionId) {
    // подкатегория должна принадлежать этой же закупке
    const [sec] = await db.select({ id: campaignSections.id }).from(campaignSections).where(and(eq(campaignSections.id, sectionId), eq(campaignSections.campaignId, campaignId))).limit(1);
    if (!sec) sectionId = null;
  }
  const values = {
    sectionId,
    title,
    description: str(fd, "description"),
    images: lines(str(fd, "images")).slice(0, 9),
    price,
    retailPrice,
    variantLabel: str(fd, "variantLabel") || "Вариант",
    variants,
    sortOrder: Number(fd.get("sortOrder")) || 0,
    isActive: !!fd.get("isActive"),
  };
  if (id) {
    // товар должен принадлежать именно этой закупке
    const upd = await db
      .update(campaignItems)
      .set(values)
      .where(and(eq(campaignItems.id, id), eq(campaignItems.campaignId, campaignId)))
      .returning({ id: campaignItems.id });
    if (!upd.length) return { error: "Товар не найден" };
  } else {
    await db.insert(campaignItems).values({ ...values, campaignId });
  }
  await syncCampaignPrice(campaignId);
  await audit(user.id, id ? "Изменён товар закупки" : "Добавлен товар в закупку", "campaign", campaignId, `${title}, ${price} ₽`);
  revalidatePath("/", "layout");
  return { ok: id ? "Товар сохранён" : "Товар добавлен" };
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
    const upd = await db.update(campaignSections).set({ name, sortOrder }).where(and(eq(campaignSections.id, id), eq(campaignSections.campaignId, campaignId))).returning({ id: campaignSections.id });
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
  // товары раздела не удаляются — они остаются в каталоге без подкатегории
  const del = await db.delete(campaignSections).where(and(eq(campaignSections.id, id), eq(campaignSections.campaignId, campaignId))).returning({ name: campaignSections.name });
  if (!del.length) return;
  await audit(user.id, "Удалена подкатегория", "campaign", campaignId, del[0].name);
  revalidatePath("/", "layout");
}

export async function deleteItemAction(fd: FormData) {
  const campaignId = Number(fd.get("campaignId"));
  const id = Number(fd.get("id"));
  const user = await assertManage(campaignId);
  // в оформленных заказах остаётся снимок названия и цены, поэтому удаление безопасно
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
      title: `Срок закупки «${c.title}» продлён`,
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

export async function saveCategoryAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const id = Number(fd.get("id")) || 0;
  const name = str(fd, "name");
  if (name.length < 2) return { error: "Укажите название" };

  // родительская категория: проверяем, что дерево не зациклится и не станет слишком глубоким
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
  if (id) await db.update(categories).set(values).where(eq(categories.id, id));
  else {
    // быстрое добавление: несколько названий через запятую или с новой строки
    const names = fd.get("multi") ? Array.from(new Set(name.split(/[\n,;]/).map((n) => n.trim()).filter((n) => n.length >= 2))) : [name];
    if (!names.length) return { error: "Укажите название" };
    for (const [i, n] of names.entries()) {
      let slug = slugify(n) || "category";
      const dup = await db.select().from(categories).where(eq(categories.slug, slug)).limit(1);
      if (dup.length) slug += `-${Math.floor(Math.random() * 900 + 100)}`;
      await db.insert(categories).values({ ...values, name: n, slug, sortOrder: sortOrder + i * 10 });
      made++;
    }
  }
  await audit(user.id, id ? "Изменена категория" : parentId ? "Создана подкатегория" : "Создана категория", "category", id || name, name);
  revalidatePath("/", "layout");
  return { ok: id ? "Сохранено" : made > 1 ? `Создано: ${made}` : "Создано" };
}

export async function deleteCategoryAction(fd: FormData) {
  const user = await requireAdmin();
  const id = Number(fd.get("id"));
  const [cat] = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
  if (!cat) return;
  // подкатегории и закупки не теряются: они переходят на уровень выше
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
