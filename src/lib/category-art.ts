/**
 * Обложки категорий в стиле Spatial Glass & Aurora.
 * Если у категории в базе нет фото — подбираем 3D-визуал по ключевым словам
 * в названии и слаге. Чистая функция, без обращения к БД.
 */

const ART: { file: string; keys: string[] }[] = [
  {
    file: "/images/categories/bedding.jpg",
    keys: ["бель", "постел", "подуш", "одеял", "простын", "плед", "полотен", "матрас", "bedding", "linens", "bedclothes", "pled", "postel", "tekstil"],
  },
  {
    file: "/images/categories/tableware.jpg",
    keys: ["посуд", "тарел", "чашк", "кружк", "стакан", "кухн", "столов", "прибор", "кастрюл", "tableware", "dishes", "dish", "kitchen", "posuda", "kruzhka"],
  },
  {
    file: "/images/categories/blocks.jpg",
    keys: ["конструктор", "игрушк", "блок", "кубик", "lego", "toys", "toy", "konstruktor", "igrushki", "kubiki"],
  },
  {
    file: "/images/categories/kids-shoes.jpg",
    keys: ["обув", "кроссов", "сандал", "ботин", "сапог", "туфл", "shoes", "sneakers", "boots", "obuv", "krossovki", "sandali"],
  },
  {
    file: "/images/categories/craft.jpg",
    keys: ["рукодел", "пряж", "вязан", "шить", "ткан", "хобби", "вышив", "рукоделие", "craft", "yarn", "hobby", "fabric", "vrexanie"],
  },
  {
    file: "/images/categories/sportswear.jpg",
    keys: ["спорт", "фитнес", "тренир", "йог", "yoga", "sport", "fitness", "velosiped", "turizm"],
  },
];

export function categoryArt(...labels: (string | null | undefined)[]): string | null {
  const haystack = labels.filter(Boolean).join(" ").toLowerCase();
  if (!haystack.trim()) return null;
  for (const art of ART) {
    if (art.keys.some((k) => haystack.includes(k))) return art.file;
  }
  return null;
}

/** Фото из базы важнее: сначала собственное изображение категории, иначе — 3D-обложка */
export function resolveCategoryImage(image: string | null | undefined, ...labels: (string | null | undefined)[]): string | null {
  if (image && image.trim()) return image;
  return categoryArt(...labels);
}
