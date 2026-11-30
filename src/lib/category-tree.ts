/** Работа с деревом категорий (чистые функции, без обращения к базе) */
export type CatNode = { id: number; parentId: number | null; slug?: string; name: string; sortOrder: number };

export const MAX_CATEGORY_DEPTH = 5;

const sortFn = (a: CatNode, b: CatNode) => a.sortOrder - b.sortOrder || a.id - b.id;

/** Категории списком «сверху вниз» с глубиной вложенности: Одежда → Спортивная одежда → … */
export function flattenTree<T extends CatNode>(cats: T[]): (T & { depth: number })[] {
  const ids = new Set(cats.map((c) => c.id));
  const byParent = new Map<number | null, T[]>();
  for (const c of cats) {
    // категория, чей родитель пропал, считается корневой
    const key = c.parentId != null && ids.has(c.parentId) && c.parentId !== c.id ? c.parentId : null;
    const list = byParent.get(key) ?? [];
    list.push(c);
    byParent.set(key, list);
  }
  const out: (T & { depth: number })[] = [];
  const seen = new Set<number>();
  const walk = (parent: number | null, depth: number) => {
    for (const c of (byParent.get(parent) ?? []).sort(sortFn)) {
      if (seen.has(c.id)) continue; // защита от циклов
      seen.add(c.id);
      out.push({ ...c, depth });
      walk(c.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

/** id категории и всех её вложенных подкатегорий */
export function descendantIds(cats: CatNode[], id: number): number[] {
  const result = new Set<number>([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const c of cats) {
      if (c.parentId != null && result.has(c.parentId) && !result.has(c.id)) {
        result.add(c.id);
        grew = true;
      }
    }
  }
  return [...result];
}

/** Путь от корня до категории: [Одежда, Спортивная одежда, Одежда для спортзала] */
export function pathTo<T extends CatNode>(cats: T[], id: number | null | undefined): T[] {
  const byId = new Map(cats.map((c) => [c.id, c]));
  const path: T[] = [];
  const seen = new Set<number>();
  let cur = id != null ? byId.get(id) : undefined;
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    path.unshift(cur);
    cur = cur.parentId != null ? byId.get(cur.parentId) : undefined;
  }
  return path;
}

export const children = <T extends CatNode>(cats: T[], id: number) => cats.filter((c) => c.parentId === id).sort(sortFn);

/** Подпись для выпадающего списка с отступом по уровню */
export const optionLabel = (name: string, depth: number) => `${"\u00A0\u00A0\u00A0".repeat(depth)}${depth ? "↳ " : ""}${name}`;
