"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, destroySession, hashPassword, verifyPassword } from "@/lib/auth";
import type { ActionState } from "@/components/ActionForm";

const safeNext = (n: FormDataEntryValue | null) => {
  const s = typeof n === "string" ? n : "";
  return s.startsWith("/") && !s.startsWith("//") ? s : "/account";
};

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function registerAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const name = str(fd, "name");
  const email = str(fd, "email").toLowerCase();
  const phone = str(fd, "phone");
  const password = String(fd.get("password") ?? "");
  if (name.length < 2) return { error: "Укажите имя" };
  if (!/^\S+@\S+\.\S+$/.test(email)) return { error: "Укажите корректную почту" };
  if (phone.replace(/\D/g, "").length < 10) return { error: "Укажите телефон в формате +7 900 000-00-00" };
  if (password.length < 8) return { error: "Пароль — не короче 8 символов" };
  if (!fd.get("consent")) return { error: "Необходимо согласие на обработку персональных данных" };
  const exists = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (exists.length) return { error: "Аккаунт с такой почтой уже существует" };
  const [u] = await db
    .insert(users)
    .values({ name, email, phone, passwordHash: hashPassword(password) })
    .returning();
  await createSession(u.id);
  redirect(safeNext(fd.get("next")));
}

export async function loginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const email = str(fd, "email").toLowerCase();
  const password = String(fd.get("password") ?? "");
  const [u] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!u || !verifyPassword(password, u.passwordHash)) return { error: "Неверная почта или пароль" };
  await createSession(u.id);
  const next = fd.get("next");
  redirect(typeof next === "string" && next ? safeNext(next) : u.role === "buyer" ? "/account" : "/admin");
}

export async function logoutAction() {
  await destroySession();
  redirect("/");
}
