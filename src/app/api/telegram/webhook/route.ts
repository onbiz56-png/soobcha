import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";

export const dynamic = "force-dynamic";

/**
 * Webhook Telegram-бота. Установите его командой:
 * https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://<домен>/api/telegram/webhook&secret_token=<TELEGRAM_WEBHOOK_SECRET>
 * Пользователь отправляет боту `/start <код>` из личного кабинета — аккаунт привязывается.
 */
export async function POST(req: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  // Публичный webhook без обязательного секрета принимать нельзя.
  if (!secret) return Response.json({ ok: false, error: "Webhook не настроен" }, { status: 503 });
  if (req.headers.get("x-telegram-bot-api-secret-token") !== secret) {
    return Response.json({ ok: false }, { status: 401 });
  }
  const update = (await req.json().catch(() => null)) as { message?: { text?: string; chat?: { id: number } } } | null;
  const text = update?.message?.text ?? "";
  const chatId = update?.message?.chat?.id;
  const m = /^\/start\s+([a-f0-9]{10})$/i.exec(text.trim());
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (m && chatId) {
    const res = await db.update(users).set({ telegramChatId: String(chatId), telegramLinkCode: null }).where(eq(users.telegramLinkCode, m[1])).returning({ id: users.id });
    if (token) {
      await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text: res.length ? "Готово! Уведомления о закупках будут приходить сюда." : "Код не найден или устарел. Сгенерируйте новый в личном кабинете." }),
      }).catch(() => {});
    }
  }
  return Response.json({ ok: true });
}
