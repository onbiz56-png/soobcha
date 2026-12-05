"use server";

import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { addresses, favorites, notifications, orders, supportTickets, users } from "@/db/schema";
import { getUser, requireUser } from "@/lib/auth";
import { joinCampaign, setOrderStatus, type JoinLine } from "@/lib/campaigns";
import { notifyAdmins } from "@/lib/notify";
import type { ActionState } from "@/components/ActionForm";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function toggleFavorite(campaignId: number) {
  const user = await getUser();
  if (!user) return;
  const ex = await db
    .select()
    .from(favorites)
    .where(and(eq(favorites.userId, user.id), eq(favorites.campaignId, campaignId)))
    .limit(1);
  if (ex.length) await db.delete(favorites).where(and(eq(favorites.userId, user.id), eq(favorites.campaignId, campaignId)));
  else await db.insert(favorites).values({ userId: user.id, campaignId }).onConflictDoNothing();
  revalidatePath("/favorites");
}

/** Поля формы вида qty__<id товара>__<индекс варианта | -1> = количество */
function parseLines(fd: FormData): JoinLine[] {
  const out: JoinLine[] = [];
  for (const [key, raw] of fd.entries()) {
    const m = /^qty__(\d+)__(-?\d+)$/.exec(key);
    if (!m) continue;
    const quantity = Math.floor(Number(raw));
    if (!quantity || quantity < 1) continue;
    out.push({ itemId: Number(m[1]), variantIndex: Number(m[2]), quantity });
  }
  return out;
}

export async function placeOrderAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const slug = str(fd, "slug");
  const user = await requireUser(`/campaigns/${slug}`);
  const campaignId = Number(fd.get("campaignId"));
  const lines = parseLines(fd);
  const contactName = str(fd, "contactName");
  const contactPhone = str(fd, "contactPhone");
  const deliveryMethod = str(fd, "deliveryMethod");
  const deliveryAddress = str(fd, "deliveryAddress");
  if (!campaignId) return { error: "Проверьте данные заказа" };
  if (!lines.length) return { error: "Выберите хотя бы один товар и укажите количество" };
  if (contactName.length < 2) return { error: "Укажите имя получателя" };
  if (contactPhone.replace(/\D/g, "").length < 10) return { error: "Укажите телефон получателя" };
  if (!deliveryMethod) return { error: "Выберите способ получения" };
  if (deliveryMethod !== "pickup" && deliveryAddress.length < 5) return { error: "Укажите адрес или пункт выдачи" };
  if (!fd.get("terms")) return { error: "Подтвердите условия закупки и оферту" };
  const res = await joinCampaign({
    campaignId,
    userId: user.id,
    lines,
    deliveryMethod,
    deliveryAddress,
    contactName,
    contactPhone,
    comment: str(fd, "comment"),
  });
  if ("error" in res) return { error: res.error };
  redirect(`/account/orders/${res.number}?new=1`);
}

export async function reportPaymentAction(fd: FormData) {
  const user = await requireUser();
  const number = str(fd, "number");
  const [o] = await db.select().from(orders).where(and(eq(orders.number, number), eq(orders.userId, user.id))).limit(1);
  if (!o || o.status !== "awaiting_payment") return;
  await db.update(orders).set({ paymentReportedAt: new Date() }).where(eq(orders.id, o.id));
  await notifyAdmins({ title: `Покупатель сообщил об оплате заказа ${o.number}`, body: `${o.contactName}, ${o.total} ₽`, link: `/admin/orders?q=${o.number}` });
  revalidatePath(`/account/orders/${number}`);
}

export async function cancelOrderAction(fd: FormData) {
  const user = await requireUser();
  const number = str(fd, "number");
  const [o] = await db.select().from(orders).where(and(eq(orders.number, number), eq(orders.userId, user.id))).limit(1);
  if (!o || !["joined", "awaiting_payment"].includes(o.status)) return;
  const changed = await setOrderStatus(o.id, "cancelled", user.id, ["joined", "awaiting_payment"]);
  if (!changed) return;
  revalidatePath("/account/orders");
  revalidatePath("/", "layout");
  redirect(`/account/orders/${number}`);
}

export async function updateProfileAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const name = str(fd, "name");
  const phone = str(fd, "phone");
  if (name.length < 2) return { error: "Укажите имя" };
  await db.update(users).set({ name, phone, maxContact: str(fd, "maxContact") || null }).where(eq(users.id, user.id));
  revalidatePath("/account/profile");
  return { ok: "Профиль сохранён" };
}

export async function updateNotificationsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  await db
    .update(users)
    .set({
      notifyOrders: !!fd.get("notifyOrders"),
      notifyMarketing: !!fd.get("notifyMarketing"),
      notifyTelegram: !!fd.get("notifyTelegram"),
      notifyMax: !!fd.get("notifyMax"),
    })
    .where(eq(users.id, user.id));
  revalidatePath("/account/profile");
  return { ok: "Настройки уведомлений сохранены" };
}

export async function generateTelegramCodeAction() {
  const user = await requireUser();
  await db.update(users).set({ telegramLinkCode: randomBytes(5).toString("hex") }).where(eq(users.id, user.id));
  revalidatePath("/account/profile");
}

export async function unlinkTelegramAction() {
  const user = await requireUser();
  await db.update(users).set({ telegramChatId: null, telegramLinkCode: null }).where(eq(users.id, user.id));
  revalidatePath("/account/profile");
}

export async function addAddressAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const label = str(fd, "label");
  const value = str(fd, "value");
  if (!label || value.length < 5) return { error: "Заполните название и адрес" };
  await db.insert(addresses).values({ userId: user.id, label, value, kind: str(fd, "kind") || "post" });
  revalidatePath("/account/addresses");
  return { ok: "Адрес добавлен" };
}

export async function deleteAddressAction(fd: FormData) {
  const user = await requireUser();
  await db.delete(addresses).where(and(eq(addresses.id, Number(fd.get("id"))), eq(addresses.userId, user.id)));
  revalidatePath("/account/addresses");
}

export async function createTicketAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const subject = str(fd, "subject");
  const message = str(fd, "message");
  if (subject.length < 3 || message.length < 10) return { error: "Опишите тему и суть обращения" };
  await db.insert(supportTickets).values({ userId: user.id, subject, message, orderNumber: str(fd, "orderNumber") || null });
  await notifyAdmins({ title: `Новое обращение: ${subject}`, link: "/admin/support" });
  revalidatePath("/account/support");
  return { ok: "Обращение отправлено. Мы ответим в личном кабинете и в мессенджере." };
}

export async function markNotificationsReadAction() {
  const user = await requireUser();
  await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, user.id)));
  revalidatePath("/account");
}
