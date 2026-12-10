import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { banners, campaignItems, campaignSections, campaigns, categories, orders, users } from "@/db/schema";
import { hashPassword } from "./auth";
import { backfillCatalog, syncCampaignPrice } from "./catalog";

const px = (id: number) => `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=1000`;
const day = 86400000;

let seeding: Promise<void> | null = null;

/** Страховка для старой базы: добавляет недостающие колонки и таблицы, если `drizzle-kit push` ещё не запускали */
async function ensureSchema() {
  const stmts = [
    sql`alter table categories add column if not exists parent_id integer references categories(id) on delete set null`,
    sql`create table if not exists brands (id serial primary key, slug text not null unique, name text not null, description text not null default '', logo text not null default '', sort_order integer not null default 0, is_active boolean not null default true, created_at timestamptz not null default now())`,
    sql`create table if not exists brand_categories (id serial primary key, brand_id integer not null references brands(id) on delete cascade, parent_id integer references brand_categories(id) on delete set null, name text not null, sort_order integer not null default 0)`,
    sql`create index if not exists brand_categories_brand_idx on brand_categories (brand_id)`,
    sql`alter table campaigns add column if not exists brand_id integer references brands(id) on delete set null`,
    sql`alter table campaigns add column if not exists brand_category_id integer references brand_categories(id) on delete set null`,
    sql`alter table products add column if not exists weight_grams integer not null default 0`,
    sql`alter table campaign_items add column if not exists weight_grams integer not null default 0`,
    sql`alter table order_items add column if not exists weight_grams integer not null default 0`,
    sql`alter table orders add column if not exists weight_grams integer not null default 0`,
    sql`alter table orders add column if not exists commission integer not null default 0`,
  ];
  for (const st of stmts) await db.execute(st);
}

export function ensureSeed() {
  if (!seeding) {
    // Демо-данные создаются только при SEED_DEMO_DATA=true; backfillCatalog() переносит старые закупки в новую модель.
    // Колонка parent_id добавляется и здесь, чтобы старая база не ломалась, если `drizzle-kit push` ещё не запускали.
    seeding = ensureSchema()
      .then(() => ensureAdmin())
      .then(() => run())
      .then(() => backfillCatalog())
      .catch((e) => {
        seeding = null;
        console.error("seed failed", e);
      });
  }
  return seeding;
}

/** Создаёт первого администратора только из явно заданных переменных, без известного пароля по умолчанию. */
async function ensureAdmin() {
  const [existingAdmin] = await db.select({ id: users.id }).from(users).where(eq(users.role, "admin")).limit(1);
  if (existingAdmin) return;

  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email && !password) {
    console.warn("Первый администратор не создан: задайте ADMIN_EMAIL и ADMIN_PASSWORD");
    return;
  }
  if (!email || !password) throw new Error("Для создания администратора нужны ADMIN_EMAIL и ADMIN_PASSWORD");
  if (password.length < 12) throw new Error("ADMIN_PASSWORD должен содержать минимум 12 символов");

  await db
    .insert(users)
    .values({ email, passwordHash: hashPassword(password), name: "Администратор", phone: "", role: "admin" })
    .onConflictDoNothing();
}

async function run() {
  if (process.env.SEED_DEMO_DATA !== "true") return;

  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(categories);
  if (n > 0) return;

  const [adminRow] = await db.select().from(users).where(eq(users.role, "admin")).limit(1);
  if (!adminRow) throw new Error("Для демонстрационных данных нужен администратор");

  const demo = await db
    .insert(users)
    .values(
      ["Анна", "Мария", "Ольга", "Елена"].map((name, i) => ({
        email: `buyer${i + 1}@example.com`,
        passwordHash: hashPassword("buyer12345"),
        name,
        phone: `+7 900 111-00-0${i}`,
      })),
    )
    .onConflictDoNothing()
    .returning();

  const cats = await db
    .insert(categories)
    .values([
      { slug: "postelnoe-bele", name: "Постельное бельё", description: "Лён, сатин, перкаль", image: px(7445081), sortOrder: 1 },
      { slug: "posuda", name: "Посуда", description: "Керамика и стекло", image: px(7674572), sortOrder: 2 },
      { slug: "konstruktory", name: "Конструкторы", description: "Для детей и взрослых", image: px(4491711), sortOrder: 3 },
      { slug: "detskaya-obuv", name: "Детская обувь", description: "Кроссовки, ботинки, сандалии", image: px(4987523), sortOrder: 4 },
      { slug: "rukodelie", name: "Товары для рукоделия", description: "Пряжа, ткани, фурнитура", image: px(5602978), sortOrder: 5 },
    ])
    .returning();
  const cat = (slug: string) => cats.find((c) => c.slug === slug)!.id;

  await db.insert(banners).values({
    title: "Покупать вместе — выгоднее",
    subtitle: "Объединяем заказы, чтобы получать лучшие условия.",
    buttonText: "Смотреть закупки",
    linkUrl: "/catalog",
    imageDesktop: "/images/hero-desktop.jpg",
    imageMobile: "/images/hero-mobile.jpg",
  });

  const now = Date.now();
  const common = {
    organizerId: adminRow?.id ?? null,
    deliveryMethods: ["pickup", "pvz", "post", "tk"],
    deliveryInfo: "Самовывоз, пункт выдачи, Почта России или транспортная компания. Стоимость доставки до пункта оплачивается отдельно.",
    refundRules: "Если цель закупки не набрана, заказы отменяются — деньги не списываются. Оплаченный заказ при отмене закупки возвращается полностью.",
    estimatedDelivery: "14–21 день после оплаты",
    supplierInfo: "Проверенный поставщик, работаем по договору. Организатор — администратор сервиса.",
    faq: [
      { q: "Когда нужно платить?", a: "Только после того, как закупка наберёт цель. Мы пришлём реквизиты в личный кабинет и в мессенджер." },
      { q: "Что если цель не набрана?", a: "Организатор может продлить сбор. Если нет — закупка закрывается, оплата не потребуется." },
    ],
    status: "open",
  };

  const created = await db
    .insert(campaigns)
    .values([
      {
        ...common,
        slug: "len-komplekt-postelnogo-belya",
        title: "Комплект постельного белья из льна",
        brand: "Lino Casa",
        shortDescription: "Умягчённый лён, натуральные оттенки",
        description: "Комплект из 100% европейского льна пре-вош. Плотность 170 г/м², не линяет, становится мягче с каждой стиркой.\n\nВ комплекте: пододеяльник, простыня, две наволочки.",
        categoryId: cat("postelnoe-bele"),
        images: [px(7445081), px(3847560), px(4045540)],
        specs: [{ name: "Состав", value: "100% лён" }, { name: "Плотность", value: "170 г/м²" }, { name: "Комплектация", value: "4 предмета" }],
        variantLabel: "Размер",
        variants: ["Полуторный", "Двуспальный", "Евро"],
        unitPrice: 8900,
        retailPrice: 12500,
        goalTarget: 120000,
        endsAt: new Date(now + 2 * day + 8 * 3600000),
      },
      {
        ...common,
        slug: "keramicheskiy-servis-pastel",
        title: "Керамический сервиз «Пастель»",
        brand: "Ceramica",
        shortDescription: "Набор на 4 персоны, матовая глазурь",
        description: "Набор из 16 предметов: тарелки обеденные, десертные, миски и кружки. Подходит для посудомоечной машины и СВЧ.",
        categoryId: cat("posuda"),
        images: [px(7674572), px(8903358), px(6611494)],
        specs: [{ name: "Материал", value: "Фаянс" }, { name: "Предметов", value: "16" }],
        variantLabel: "Цвет",
        variants: ["Молочный", "Оливковый", "Бежевый"],
        unitPrice: 4200,
        retailPrice: 5900,
        goalTarget: 20,
        goalType: "orders",
        endsAt: new Date(now + 5 * day),
      },
      {
        ...common,
        slug: "derevyannyy-konstruktor-nabor",
        title: "Деревянный конструктор, 100 деталей",
        brand: "WoodPlay",
        shortDescription: "Развивающий набор от 3 лет",
        description: "Безопасная древесина бука, окрашено водными красками. Хранится в холщовом мешке.",
        categoryId: cat("konstruktory"),
        images: [px(7269700), px(31247006), px(4491711)],
        specs: [{ name: "Возраст", value: "3+" }, { name: "Деталей", value: "100" }],
        variantLabel: "Набор",
        variants: [],
        unitPrice: 2400,
        retailPrice: 3100,
        goalTarget: 60,
        goalType: "units",
        endsAt: new Date(now + 1 * day + 3 * 3600000),
      },
      {
        ...common,
        slug: "detskie-krossovki-demi",
        title: "Детские кроссовки демисезонные",
        brand: "Little Step",
        shortDescription: "Лёгкие, на липучках, размеры 24–34",
        description: "Дышащий текстиль, гибкая подошва, ортопедическая стелька.",
        categoryId: cat("detskaya-obuv"),
        images: [px(4987523), px(2271522), px(30395128)],
        specs: [{ name: "Сезон", value: "Весна–осень" }, { name: "Материал", value: "Текстиль" }],
        variantLabel: "Размер",
        variants: ["26", "28", "30", "32", "34"],
        unitPrice: 2900,
        goalTarget: 90000,
        endsAt: new Date(now + 9 * day),
      },
      {
        ...common,
        slug: "pryazha-merinos",
        title: "Пряжа меринос, набор из 10 мотков",
        brand: "Yarn Studio",
        shortDescription: "Мягкая пряжа для пледов и свитеров",
        description: "100% мериносовая шерсть, 50 г / 125 м. Набор в натуральных оттенках.",
        categoryId: cat("rukodelie"),
        images: [px(5602978), px(4601228), px(39326745)],
        specs: [{ name: "Состав", value: "100% меринос" }, { name: "Вес мотка", value: "50 г" }],
        variantLabel: "Палитра",
        variants: ["Природные оттенки", "Пастельные"],
        unitPrice: 3600,
        retailPrice: 4800,
        goalTarget: 50000,
        endsAt: new Date(now + 6 * day),
      },
      {
        ...common,
        slug: "posuda-stekla-skoro",
        title: "Стеклянные стаканы ручной работы",
        brand: "Glass Atelier",
        shortDescription: "Набор из 6 стаканов",
        description: "Дымчатое стекло, ручная выдувка.",
        categoryId: cat("posuda"),
        images: [px(8903358), px(6611494)],
        specs: [{ name: "Объём", value: "300 мл" }],
        variantLabel: "Вариант",
        variants: [],
        unitPrice: 3200,
        goalTarget: 40000,
        status: "scheduled",
        startsAt: new Date(now + 3 * day),
        endsAt: new Date(now + 14 * day),
      },
      {
        ...common,
        slug: "percal-komplekt-sobran",
        title: "Перкалевое бельё «Сливки»",
        brand: "Lino Casa",
        shortDescription: "Закупка собрана, заказ у поставщика",
        description: "Перкаль 100% хлопок, 130 г/м².",
        categoryId: cat("postelnoe-bele"),
        images: [px(3847560), px(4045540)],
        specs: [{ name: "Состав", value: "100% хлопок" }],
        variantLabel: "Размер",
        variants: ["Двуспальный", "Евро"],
        unitPrice: 6500,
        goalTarget: 30000,
        status: "supplier",
        endsAt: new Date(now - 2 * day),
      },
    ])
    .returning();

  const byslug = (s: string) => created.find((c) => c.slug === s)!;

  // демо-каталоги: у льняной закупки и у сервиза несколько своих товаров
  const linen = byslug("len-komplekt-postelnogo-belya");
  const service = byslug("keramicheskiy-servis-pastel");
  const [secSets, secAcc] = await db
    .insert(campaignSections)
    .values([
      { campaignId: linen.id, name: "Комплекты", sortOrder: 10 },
      { campaignId: linen.id, name: "Аксессуары и текстиль", sortOrder: 20 },
    ])
    .returning();
  await db.insert(campaignItems).values([
    { campaignId: linen.id, sectionId: secSets.id, title: "Комплект постельного белья из льна", description: "Пододеяльник, простыня, две наволочки.", images: linen.images, price: 8900, retailPrice: 12500, variantLabel: "Размер", variants: ["Полуторный", "Двуспальный", "Евро"], sortOrder: 10 },
    { campaignId: linen.id, sectionId: secAcc.id, title: "Льняная наволочка, 2 шт.", description: "Дополнительная пара наволочек 50×70.", images: [px(4045540)], price: 1600, retailPrice: 2300, variantLabel: "Цвет", variants: ["Молочный", "Серо-зелёный"], sortOrder: 20 },
    { campaignId: linen.id, sectionId: secAcc.id, title: "Льняное покрывало", description: "Лёгкое покрывало на кровать или диван.", images: [px(3847560)], price: 5400, variantLabel: "Размер", variants: ["160×220", "220×240"], sortOrder: 30 },
    { campaignId: service.id, title: "Сервиз «Пастель», 16 предметов", description: "Тарелки обеденные и десертные, миски, кружки.", images: service.images, price: 4200, retailPrice: 5900, variantLabel: "Цвет", variants: ["Молочный", "Оливковый", "Бежевый"], sortOrder: 10 },
    { campaignId: service.id, title: "Кружка «Пастель», 2 шт.", images: [px(8903358)], price: 900, variantLabel: "Цвет", variants: ["Молочный", "Оливковый"], sortOrder: 20 },
    { campaignId: service.id, title: "Салатник большой", images: [px(6611494)], price: 1200, variants: [], sortOrder: 30 },
  ]);
  await syncCampaignPrice(linen.id);
  await syncCampaignPrice(service.id);

  const buyers = demo.length ? demo : await db.select().from(users).where(eq(users.role, "buyer")).limit(4);
  if (!buyers.length) return;
  const mk = (i: number, slug: string, qty: number, status: string, variant = "") => {
    const c = byslug(slug);
    return {
      number: `ЗК-${100100 + Math.floor(Math.random() * 800000)}`,
      userId: buyers[i % buyers.length].id,
      campaignId: c.id,
      variant: variant || c.variants[0] || "",
      quantity: qty,
      unitPrice: c.unitPrice,
      total: c.unitPrice * qty,
      status,
      deliveryMethod: "pvz",
      deliveryAddress: "Москва, ПВЗ СДЭК",
      contactName: buyers[i % buyers.length].name,
      contactPhone: buyers[i % buyers.length].phone,
    };
  };
  const seen = new Set<string>();
  const rows = [
    mk(0, "len-komplekt-postelnogo-belya", 3, "joined"),
    mk(1, "len-komplekt-postelnogo-belya", 4, "joined", "Евро"),
    mk(2, "len-komplekt-postelnogo-belya", 2, "joined"),
    mk(0, "keramicheskiy-servis-pastel", 1, "joined"),
    mk(1, "keramicheskiy-servis-pastel", 1, "joined"),
    mk(2, "keramicheskiy-servis-pastel", 1, "joined"),
    mk(3, "keramicheskiy-servis-pastel", 1, "joined"),
    mk(1, "derevyannyy-konstruktor-nabor", 20, "joined"),
    mk(2, "derevyannyy-konstruktor-nabor", 24, "joined"),
    mk(3, "derevyannyy-konstruktor-nabor", 12, "joined"),
    mk(0, "detskie-krossovki-demi", 5, "joined", "28"),
    mk(2, "pryazha-merinos", 4, "joined"),
    mk(0, "percal-komplekt-sobran".replace("percal", "percal"), 2, "paid"),
    mk(1, "percal-komplekt-sobran", 3, "paid", "Евро"),
  ].filter((r) => (seen.has(r.number) ? false : (seen.add(r.number), true)));
  await db.insert(orders).values(rows).onConflictDoNothing();
}
