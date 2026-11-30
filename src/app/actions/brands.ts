"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { brandCategories, brands } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { descendantIds, MAX_CATEGORY_DEPTH, pathTo } from "@/lib/category-tree";
import { slugify } from "@/lib/format";
import { audit } from "@/lib/notify";
import type { ActionState } from "@/components/ActionForm";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

/* --------------------------------- бренды --------------------------------- */

export async function saveBrandAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const id = Number(fd.get("id")) || 0;
  const name = str(fd, "name");
  if (name.length < 2) return { error: "Укажите название бренда" };
  const values = {
    name,
    description: str(fd, "description"),
    logo: str(fd, "logo").split(/\r?\n/)[0]?.trim() ?? "",
    sortOrder: Number(fd.get("sortOrder")) || 0,
    isActive: id ? !!fd.get("isActive") : true,
  };
  if (id) {
    await db.update(brands).set(values).where(eq(brands.id, id));
    await audit(user.id, "Изменён бренд", "brand", id, name);
    revalidatePath("/", "layout");
    return { ok: "Сохранено" };
  }
  let slug = slugify(name) || "brand";
  const dup = await db.select({ id: brands.id }).from(brands).where(eq(brands.slug, slug)).limit(1);
  if (dup.length) slug += `-${Math.floor(Math.random() * 900 + 100)}`;
  const [b] = await db.insert(brands).values({ ...values, slug }).returning({ id: brands.id });
  await audit(user.id, "Создан бренд", "brand", b.id, name);
  revalidatePath("/", "layout");
  redirect(`/admin/brands/${b.id}`);
}

export async function deleteBrandAction(fd: FormData) {
  const user = await requireAdmin();
  const id = Number(fd.get("id"));
  const [b] = await db.select().from(brands).where(eq(brands.id, id)).limit(1);
  if (!b) return;
  // категории бренда удаляются вместе с ним, закупки остаются — просто без привязки к бренду
  await db.delete(brands).where(eq(brands.id, id));
  await audit(user.id, "Удалён бренд", "brand", id, b.name);
  revalidatePath("/", "layout");
  redirect("/admin/brands");
}

/* ---------------------- категории и подкатегории бренда ---------------------- */

export async function saveBrandCategoryAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const brandId = Number(fd.get("brandId")) || 0;
  const id = Number(fd.get("id")) || 0;
  const name = str(fd, "name");
  if (!brandId) return { error: "Бренд не найден" };
  if (name.length < 2) return { error: "Укажите название" };

  const all = await db.select().from(brandCategories).where(eq(brandCategories.brandId, brandId));
  const parentId = Number(fd.get("parentId")) || null;
  if (parentId) {
    if (!all.some((c) => c.id === parentId)) return { error: "Родительская категория не найдена" };
    if (id && descendantIds(all, id).includes(parentId)) return { error: "Нельзя поместить категорию внутрь самой себя или своей подкатегории" };
    if (pathTo(all, parentId).length >= MAX_CATEGORY_DEPTH) return { error: `Не больше ${MAX_CATEGORY_DEPTH} уровней вложенности` };
  }
  const sortOrder = Number(fd.get("sortOrder")) || 0;

  if (id) {
    const upd = await db.update(brandCategories).set({ name, parentId, sortOrder }).where(eq(brandCategories.id, id)).returning({ id: brandCategories.id });
    if (!upd.length) return { error: "Категория не найдена" };
    await audit(user.id, "Изменена категория бренда", "brand", brandId, name);
    revalidatePath("/", "layout");
    return { ok: "Сохранено" };
  }
  // быстрое добавление: несколько названий через запятую или с новой строки
  const names = fd.get("multi") ? Array.from(new Set(name.split(/[\n,;]/).map((n) => n.trim()).filter((n) => n.length >= 2))) : [name];
  if (!names.length) return { error: "Укажите название" };
  await db.insert(brandCategories).values(names.map((n, i) => ({ brandId, parentId, name: n, sortOrder: sortOrder + i * 10 })));
  await audit(user.id, parentId ? "Добавлены подкатегории бренда" : "Добавлены категории бренда", "brand", brandId, names.join(", "));
  revalidatePath("/", "layout");
  return { ok: names.length > 1 ? `Создано: ${names.length}` : "Создано" };
}

export async function deleteBrandCategoryAction(fd: FormData) {
  const user = await requireAdmin();
  const id = Number(fd.get("id"));
  const [cat] = await db.select().from(brandCategories).where(eq(brandCategories.id, id)).limit(1);
  if (!cat) return;
  // подкатегории переходят на уровень выше; закупки отвяжутся от удалённой категории (останутся у бренда)
  await db.update(brandCategories).set({ parentId: cat.parentId }).where(eq(brandCategories.parentId, id));
  await db.delete(brandCategories).where(eq(brandCategories.id, id));
  await audit(user.id, "Удалена категория бренда", "brand", cat.brandId, cat.name);
  revalidatePath("/", "layout");
}
