"use client";

import { useState, useTransition } from "react";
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
}: {
  campaignId: number;
  items: CampaignItem[];
  sections: CampaignSection[];
  categories?: Category[];
  libraryProducts?: Product[];
}) {
  const [items, setItems] = useState<CampaignItem[]>(initialItems);
  const [dragId, setDragId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [selectedProdIds, setSelectedProdIds] = useState<number[]>([]);
  const [librarySearch, setLibrarySearch] = useState("");
  const [isPending, startTransition] = useTransition();

  const nextSort = items.reduce((m, i) => Math.max(m, i.sortOrder), 0) + 10;
  const nextSectionSort = sections.reduce((m, s) => Math.max(m, s.sortOrder), 0) + 10;

  // П. 2: Перетаскивание карточек бегунком (drag-and-drop)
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

  function toggleProdSelect(id: number) {
    setSelectedProdIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function handleAddFromLibrary() {
    if (!selectedProdIds.length) return;
    startTransition(async () => {
      await addProductsToCampaignAction(campaignId, selectedProdIds);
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
              {libraryOpen ? "Закрыть склад" : `+ Выбрать со склада (${libraryProducts.length})`}
            </button>
          )}
        </div>
      </div>

      {/* Модальный / раскрывающийся блок выбора готовых товаров со склада (п. 4) */}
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
          <div className="grid max-h-96 gap-3 overflow-y-auto sm:grid-cols-3">
            {filteredLibrary.map((p) => {
              const checked = selectedProdIds.includes(p.id);
              return (
                <label
                  key={p.id}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-2.5 transition ${
                    checked ? "border-olive bg-beige/70" : "border-line bg-white hover:border-olive/50"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleProdSelect(p.id)}
                    className="h-4 w-4 accent-[#73765d]"
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.images[0] && <img src={p.images[0]} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{p.title}</p>
                    <p className="text-xs text-muted">{formatMoney(p.price)}</p>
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

      {/* Подкатегории внутри закупки */}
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

      {/* П. 2: Сетка по 3 товара в строке с перетаскиванием бегунком */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((it, idx) => (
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

              {it.images[0] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={it.images[0]} alt="" className="mb-2 aspect-square w-full rounded-lg object-cover" />
              )}
              <h3 className="line-clamp-2 text-sm font-medium">{it.title}</h3>
              <p className="mt-1 text-sm font-semibold">{formatMoney(it.price)}</p>
              {it.variants.length > 0 && (
                <p className="mt-1 truncate text-xs text-muted">{it.variantLabel}: {it.variants.join(", ")}</p>
              )}
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-line pt-2">
              <span className="text-[11px] text-muted">Фото: {it.images.length}</span>
              <form action={deleteItemAction}>
                <input type="hidden" name="campaignId" value={campaignId} />
                <input type="hidden" name="id" value={it.id} />
                <button className="text-xs text-[#8a3a28] hover:underline">Убрать</button>
              </form>
            </div>
          </div>
        ))}
      </div>

      {/* Окно редактирования выбранного товара */}
      {editingId && (() => {
        const target = items.find((x) => x.id === editingId);
        if (!target) return null;
        return (
          <div className="card border-2 border-olive p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-medium">Редактирование: {target.title}</h3>
              <button type="button" onClick={() => setEditingId(null)} className="btn btn-outline btn-sm">Закрыть</button>
            </div>
            <ItemForm campaignId={campaignId} item={target} sections={sections} categories={categories} />
          </div>
        );
      })()}

      {/* Создание нового товара */}
      <details className="card p-4" open={!items.length}>
        <summary className="cursor-pointer font-medium text-olive">+ Создать новый товар</summary>
        <div className="mt-4 border-t border-line pt-4">
          <ItemForm campaignId={campaignId} sections={sections} categories={categories} nextSort={nextSort} />
        </div>
      </details>
    </section>
  );
}
