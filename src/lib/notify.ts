import "server-only";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, notifications, users } from "@/db/schema";

type Payload = {
  title: string;
  body?: string;
  link?: string;
  kind?: "order" | "marketing";
};

async function sendTelegram(chatId: string, text: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text }),
      signal: AbortSignal.timeout(4000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Создаёт уведомление в личном кабинете и дублирует его в Telegram (если бот настроен
 * и пользователь привязал аккаунт). Канал MAX подготовлен: контакт хранится в профиле,
 * отправка подключается после выбора провайдера (MAX_BOT_TOKEN).
 */
export async function notifyUser(userId: number, p: Payload) {
  const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!u) return;
  const kind = p.kind ?? "order";
  if (kind === "marketing" && !u.notifyMarketing) return;
  if (kind === "order" && !u.notifyOrders) {
    // важные уведомления по заказу сохраняем в кабинете всегда
  }
  const channels = ["site"];
  const text = p.body ? `${p.title}\n\n${p.body}` : p.title;
  const allowExternal = kind === "marketing" ? u.notifyMarketing : true;
  if (allowExternal && u.notifyTelegram && u.telegramChatId) {
    if (await sendTelegram(u.telegramChatId, text)) channels.push("telegram");
  }
  if (allowExternal && u.notifyMax && u.maxContact && process.env.MAX_BOT_TOKEN) {
    // TODO: подключить отправку в MAX после выбора провайдера
  }
  await db.insert(notifications).values({
    userId,
    kind,
    title: p.title,
    body: p.body ?? "",
    link: p.link ?? null,
    channels: channels.join(","),
  });
}

export async function notifyMany(userIds: number[], p: Payload) {
  for (const id of Array.from(new Set(userIds))) {
    await notifyUser(id, p);
  }
}

export async function notifyAdmins(p: Payload) {
  const admins = await db.select({ id: users.id }).from(users).where(inArray(users.role, ["admin"]));
  await notifyMany(
    admins.map((a) => a.id),
    p,
  );
}

export async function audit(actorId: number | null, action: string, entity: string, entityId: string | number, details = "") {
  await db.insert(auditLogs).values({ actorId, action, entity, entityId: String(entityId), details });
}
