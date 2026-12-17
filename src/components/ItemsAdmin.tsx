"use client";

import { useEffect, useState, useTransition } from "react";
import type { CampaignItem, CampaignSection, Category, Product } from "@/db/schema";
import {
  addProductsToCampaignAction,
  deleteItemAction,
  deleteSectionAction,
  reorderCampaignItemsAction,
  saveSectionAction,
} from "@/app/actions/admin";
import { formatMoney } from "@/lib/format";
import ActionForm from "./ActionForm";
import ItemForm from "./ItemForm";

export default function ItemsAdmin({
  campaignId,
  items: initialItems,
  sections,
  categories = [],
  libraryProducts = [],
  canManageGlobals = false,
}: {
  campaignId: number;
  items: CampaignItem[];
  sections: CampaignSection[];
  categories?: Category[];
  libraryProducts?: Product[];
  canManageGlobals?: boolean;
}) {
  const [items, setItems] = useState<CampaignItem[]>(initialItems);
  const [dragId, setDragId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [selectedProdIds, setSelectedProdIds] = useState<number[]>([]);
  const [librarySearch, setLibrarySearch] = useState("");
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Редактор раскрывается на месте карточки — подкручиваем к нему экран
  useEffect(() => {
    if (editingId == null) return;
    const el = document.getElementById(`item-edit-${editingId}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [editingId]);

  const nextSort = items.reduce((m, i) => Math.max(m, i.sortOrder), 0) + 10;
  const nextSectionSort = sections.reduce((m, s) => Math.max(m, s.sortOrder), 0) + 10;

  // Множество ID товаров со склада и названий, которые УЖЕ добавлены в эту закупку
  const addedProductIds = new Set(
    items.map((i) => i.productId).filter((id): id is number => id != null),
  );
  const addedTitles = new Set(items.map((i) => i.title.trim().toLowerCase()));

  const isAlreadyAdded = (p: Product) =>
    addedProductIds.has(p.id) || addedTitles.has(p.title.trim().toLowerCase());

  const availableCount = libraryProducts.filter((p) => !isAlreadyAdded(p)).length;

  function handleDrop(targetId: number) {
    if (dragId == null || dragId === targetId) return;
    const fromIdx = items.findIndex((i) => i.id === dragId);
    const toIdx = items.findIndex((i) => i.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;

    const updated = [...items];
    const [moved] = updated.splice(fromIdx, 1);
    updated.splice(toIdx, 0, moved);
    setItems(updated);
    setDragId(null);

    startTransition(async () => {
      await reorderCampaignItemsAction(campaignId, updated.map((x) => x.id));
    });
  }

  function toggleProdSelect(p: Product) {
    if (isAlreadyAdded(p)) return;
    setLibraryError(null);
    setSelectedProdIds((prev) => (prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]));
  }

  function handleAddFromLibrary() {
    const validIds = selectedProdIds.filter((id) => {
      const prod = libraryProducts.find((p) => p.id === id);
      return prod && !isAlreadyAdded(prod);
    });
    if (!validIds.length) {
      setLibraryError("Все выбранные товары уже добавлены в эту закупку");
      return;
    }
    startTransition(async () => {
      const res = await addProductsToCampaignAction(campaignId, validIds);
      if (res && "error" in res && res.error) {
        setLibraryError(res.error);
        return;
      }
      setSelectedProdIds([]);
      setLibraryOpen(false);
      window.location.reload();
    });
  }

  const filteredLibrary = libraryProducts.filter((p) =>
    p.title.toLowerCase().includes(librarySearch.trim().toLowerCase()),
  );

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl">Каталог закупки ({items.length})</h2>
          <p className="text-xs text-muted">Перетаскивайте карточки за значок ⋮⋮, чтобы менять порядок отображения.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {libraryProducts.length > 0 && (
            <button type="button" onClick={() => setLibraryOpen((v) => !v)} className="btn btn-primary btn-sm">
              {libraryOpen ? "Закрыть склад" : `+ Выбрать со склада (доступно ${availableCount} из ${libraryProducts.length})`}
            </button>
          )}
        </div>
      </div>

      {libraryOpen && (
        <div className="card space-y-4 border-2 border-olive p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-medium">Добавить товары со склада</h3>
            <input
              value={librarySearch}
              onChange={(e) => setLibrarySearch(e.target.value)}
              placeholder="Поиск товара на складе..."
              className="input !min-h-9 !w-64 text-sm"
            />
          </div>
          {libraryError && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{libraryError}</p>}
          <div className="grid max-h-96 gap-3 overflow-y-auto sm:grid-cols-3">
            {filteredLibrary.map((p) => {
              const alreadyAdded = isAlreadyAdded(p);
              const checked = !alreadyAdded && selectedProdIds.includes(p.id);
              const prodImgs = Array.isArray(p.images) ? p.images : [];
              return (
                <label
                  key={p.id}
                  className={`flex items-center gap-3 rounded-xl border p-2.5 transition ${
                    alreadyAdded
                      ? "cursor-not-allowed border-line bg-stone-100 opacity-60"
                      : checked
                        ? "cursor-pointer border-olive bg-beige/70"
                        : "cursor-pointer border-line bg-white hover:border-olive/50"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={alreadyAdded}
                    onChange={() => toggleProdSelect(p)}
                    className="h-4 w-4 accent-[#73765d]"
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {prodImgs[0] && <img src={prodImgs[0]} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{p.title}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs text-muted">{formatMoney(p.price)}</p>
                      {alreadyAdded && <span className="badge text-[10px]">Уже в закупке</span>}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
          <div className="flex items-center justify-between border-t border-line pt-3">
            <span className="text-xs text-muted">Выбрано: {selectedProdIds.length}</span>
            <button
              type="button"
              disabled={!selectedProdIds.length || isPending}
              onClick={handleAddFromLibrary}
              className="btn btn-primary btn-sm"
            >
              {isPending ? "Добавляем..." : "Добавить выбранные в закупку"}
            </button>
          </div>
        </div>
      )}

      <details className="card p-4">
        <summary className="cursor-pointer text-sm font-medium">Разделы внутри закупки ({sections.length})</summary>
        <div className="mt-3 space-y-3 border-t border-line pt-3">
          {sections.map((s) => (
            <div key={s.id} className="flex flex-wrap items-start gap-2">
              <ActionForm action={saveSectionAction} submit="Сохранить" className="flex flex-1 flex-wrap items-end gap-2" submitClass="btn btn-outline btn-sm">
                <input type="hidden" name="campaignId" value={campaignId} />
                <input type="hidden" name="id" value={s.id} />
                <input name="name" defaultValue={s.name} required className="input !min-h-9 !w-56 text-sm" />
                <input name="sortOrder" type="number" defaultValue={s.sortOrder} className="input !min-h-9 !w-20 text-sm" />
              </ActionForm>
              <form action={deleteSectionAction}>
                <input type="hidden" name="campaignId" value={campaignId} />
                <input type="hidden" name="id" value={s.id} />
                <button className="btn btn-outline btn-sm">Удалить</button>
              </form>
            </div>
          ))}
          <ActionForm action={saveSectionAction} submit="Добавить раздел" className="flex flex-wrap items-end gap-2 pt-2" submitClass="btn btn-primary btn-sm">
            <input type="hidden" name="campaignId" value={campaignId} />
            <input name="name" required placeholder="Название раздела" className="input !min-h-9 !w-56 text-sm" />
            <input name="sortOrder" type="number" defaultValue={nextSectionSort} className="input !min-h-9 !w-20 text-sm" />
          </ActionForm>
        </div>
      </details>

      {!items.length && (
        <p className="rounded-xl bg-beige px-4 py-3 text-sm">В каталоге пока нет товаров. Выберите их со склада выше или создайте новый товар ниже.</p>
      )}

      <div className="grid-cards-3">
        {items.map((it, idx) => {
          const itemImgs = Array.isArray(it.images) ? it.images : [];
          const itemVars = Array.isArray(it.variants) ? it.variants : [];
          if (editingId === it.id) {
            return (
              <div
                key={it.id}
                id={`item-edit-${it.id}`}
                style={{ gridColumn: "1 / -1" }}
                className="card border-2 border-olive p-5 scroll-mt-24"
              >
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h3 className="text-lg font-medium">Редактирование: {it.title}</h3>
                  <button type="button" onClick={() => setEditingId(null)} className="btn btn-outline btn-sm">
                    Закрыть
                  </button>
                </div>
                <ItemForm
                  campaignId={campaignId}
                  item={it}
                  sections={sections}
                  categories={categories}
                  canManageGlobals={canManageGlobals}
                />
              </div>
            );
          }
          return (
            <div
              key={it.id}
              draggable
              onDragStart={() => setDragId(it.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDrop(it.id)}
              className={`card flex flex-col justify-between p-3 transition ${
                dragId === it.id ? "opacity-50 ring-2 ring-olive" : ""
              }`}
            >
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span
                    title="Потяните, чтобы изменить порядок"
                    className="cursor-grab select-none rounded bg-beige px-2 py-0.5 text-xs font-bold text-muted active:cursor-grabbing"
                  >
                    ⋮⋮ #{idx + 1}
                  </span>
                  <div className="flex items-center gap-1">
                    {!it.isActive && <span className="badge text-[10px]">Скрыт</span>}
                    <button
                      type="button"
                      onClick={() => setEditingId(editingId === it.id ? null : it.id)}
                      className="btn btn-outline !min-h-7 !px-2.5 !py-1 text-xs"
                    >
                      {editingId === it.id ? "Свернуть" : "Изменить"}
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setEditingId(it.id)}
                  className="block w-full cursor-pointer text-left"
                  title="Открыть товар"
                >
                  {itemImgs[0] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={itemImgs[0]} alt="" className="mb-2 aspect-square w-full rounded-lg object-cover" />
                  )}
                  <h3 className="line-clamp-2 text-sm font-medium">{it.title}</h3>
                  <p className="mt-1 text-sm font-semibold">{formatMoney(it.price)}</p>
                </button>
                {itemVars.length > 0 && (
                  <p className="mt-1 truncate text-xs text-muted">{it.variantLabel}: {itemVars.join(", ")}</p>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-line pt-2">
                <span className="text-[11px] text-muted">Фото: {itemImgs.length}</span>
                <form action={deleteItemAction}>
                  <input type="hidden" name="campaignId" value={campaignId} />
                  <input type="hidden" name="id" value={it.id} />
                  <button className="text-xs text-[#8a3a28] hover:underline">Убрать</button>
                </form>
              </div>
            </div>
          );
        })}
      </div>

      <details className="card p-4" open={!items.length}>
        <summary className="cursor-pointer font-medium text-olive">+ Создать новый товар</summary>
        <div className="mt-4 border-t border-line pt-4">
          <ItemForm campaignId={campaignId} sections={sections} categories={categories} canManageGlobals={canManageGlobals} nextSort={nextSort} />
        </div>
      </details>
    </section>
  );
}
