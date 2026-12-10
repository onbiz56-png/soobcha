import {
  type AnyPgColumn,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    name: text("name").notNull(),
    phone: text("phone").notNull().default(""),
    role: text("role").notNull().default("buyer"), // buyer | organizer | admin
    telegramChatId: text("telegram_chat_id"),
    telegramLinkCode: text("telegram_link_code"),
    maxContact: text("max_contact"),
    notifyOrders: boolean("notify_orders").notNull().default(true),
    notifyMarketing: boolean("notify_marketing").notNull().default(false),
    notifyTelegram: boolean("notify_telegram").notNull().default(true),
    notifyMax: boolean("notify_max").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("users_email_idx").on(t.email)],
);

export const sessions = pgTable("sessions", {
  token: text("token").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

/** Глобальные настройки и дефолтные условия закупок */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  image: text("image").notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(0),
  parentId: integer("parent_id").references((): AnyPgColumn => categories.id, { onDelete: "set null" }),
});

/** Раздел «Бренды» */
export const brands = pgTable("brands", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  logo: text("logo").notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const brandCategories = pgTable(
  "brand_categories",
  {
    id: serial("id").primaryKey(),
    brandId: integer("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "cascade" }),
    parentId: integer("parent_id").references((): AnyPgColumn => brandCategories.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("brand_categories_brand_idx").on(t.brandId)],
);

export const banners = pgTable("banners", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  subtitle: text("subtitle").notNull().default(""),
  buttonText: text("button_text").notNull().default("Смотреть закупки"),
  linkUrl: text("link_url").notNull().default("/catalog"),
  imageDesktop: text("image_desktop").notNull(),
  imageMobile: text("image_mobile").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
});

export type Spec = { name: string; value: string };
export type Faq = { q: string; a: string };

/** Конфигурация варианта (цвета) с привязкой конкретных фото */
export type VariantConfig = {
  name: string;
  colorHex?: string;
  images: string[]; // ссылки на фото из общего пула товара (до 15 шт)
  price?: number | null; // опциональная индивидуальная цена цвета
};

export type DefaultCampaignTerms = {
  deliveryMethods: string[];
  deliveryInfo: string;
  refundRules: string;
  estimatedDelivery: string;
  supplierInfo: string;
  paymentInstructions: string;
  faq: Faq[];
};

export const campaigns = pgTable(
  "campaigns",
  {
    id: serial("id").primaryKey(),
    campaignNumber: integer("campaign_number").notNull().default(1), // порядковый номер закупки (например, Закупка 1)
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    brand: text("brand").notNull().default(""),
    brandId: integer("brand_id").references(() => brands.id, { onDelete: "set null" }),
    brandCategoryId: integer("brand_category_id").references(() => brandCategories.id, { onDelete: "set null" }),
    shortDescription: text("short_description").notNull().default(""),
    description: text("description").notNull().default(""),
    categoryId: integer("category_id").references(() => categories.id, { onDelete: "set null" }),
    organizerId: integer("organizer_id").references(() => users.id, { onDelete: "set null" }),
    images: jsonb("images").$type<string[]>().notNull().default([]),
    specs: jsonb("specs").$type<Spec[]>().notNull().default([]),
    variantLabel: text("variant_label").notNull().default("Цвет"),
    variants: jsonb("variants").$type<string[]>().notNull().default([]),
    unitPrice: integer("unit_price").notNull(),
    retailPrice: integer("retail_price"),
    goalType: text("goal_type").notNull().default("amount"),
    goalTarget: integer("goal_target").notNull(),
    maxTarget: integer("max_target"),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull().defaultNow(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    closeOnGoal: boolean("close_on_goal").notNull().default(true),
    status: text("status").notNull().default("draft"),
    useCustomTerms: boolean("use_custom_terms").notNull().default(false), // если false — берутся глобальные условия
    deliveryMethods: jsonb("delivery_methods").$type<string[]>().notNull().default([]),
    deliveryInfo: text("delivery_info").notNull().default(""),
    refundRules: text("refund_rules").notNull().default(""),
    estimatedDelivery: text("estimated_delivery").notNull().default(""),
    supplierInfo: text("supplier_info").notNull().default(""),
    paymentInstructions: text("payment_instructions").notNull().default(""),
    faq: jsonb("faq").$type<Faq[]>().notNull().default([]),
    extensionCount: integer("extension_count").notNull().default(0),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("campaigns_status_idx").on(t.status),
    index("campaigns_category_idx").on(t.categoryId),
    index("campaigns_brand_idx").on(t.brandId),
  ],
);

/** Независимый склад/библиотека товаров (создаются отдельно и добавляются в любые закупки) */
export const products = pgTable(
  "products",
  {
    id: serial("id").primaryKey(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    categoryId: integer("category_id").references(() => categories.id, { onDelete: "set null" }),
    subcategoryId: integer("subcategory_id").references(() => categories.id, { onDelete: "set null" }),
    images: jsonb("images").$type<string[]>().notNull().default([]), // до 15 фото
    price: integer("price").notNull(),
    retailPrice: integer("retail_price"),
    weightGrams: integer("weight_grams").notNull().default(0),
    variantLabel: text("variant_label").notNull().default("Цвет"),
    variants: jsonb("variants").$type<string[]>().notNull().default([]),
    variantConfigs: jsonb("variant_configs").$type<VariantConfig[]>().notNull().default([]),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("products_category_idx").on(t.categoryId)],
);

/** Подкатегории (разделы) каталога конкретной закупки */
export const campaignSections = pgTable(
  "campaign_sections",
  {
    id: serial("id").primaryKey(),
    campaignId: integer("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("campaign_sections_campaign_idx").on(t.campaignId)],
);

/** Товары внутри конкретной закупки (могут быть связаны со складом products или созданы на месте) */
export const campaignItems = pgTable(
  "campaign_items",
  {
    id: serial("id").primaryKey(),
    campaignId: integer("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    productId: integer("product_id").references(() => products.id, { onDelete: "set null" }),
    sectionId: integer("section_id").references(() => campaignSections.id, { onDelete: "set null" }),
    categoryId: integer("category_id").references(() => categories.id, { onDelete: "set null" }),
    subcategoryId: integer("subcategory_id").references(() => categories.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    images: jsonb("images").$type<string[]>().notNull().default([]), // до 15 фото
    price: integer("price").notNull(),
    retailPrice: integer("retail_price"),
    weightGrams: integer("weight_grams").notNull().default(0),
    variantLabel: text("variant_label").notNull().default("Цвет"),
    variants: jsonb("variants").$type<string[]>().notNull().default([]),
    variantConfigs: jsonb("variant_configs").$type<VariantConfig[]>().notNull().default([]),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("campaign_items_campaign_idx").on(t.campaignId), index("campaign_items_product_idx").on(t.productId)],
);

export const orders = pgTable(
  "orders",
  {
    id: serial("id").primaryKey(),
    number: text("number").notNull().unique(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    campaignId: integer("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    variant: text("variant").notNull().default(""),
    quantity: integer("quantity").notNull().default(1),
    unitPrice: integer("unit_price").notNull(),
    total: integer("total").notNull(),
    commission: integer("commission").notNull().default(0), // часть total — комиссия организатора (уже в цене)
    weightGrams: integer("weight_grams").notNull().default(0),
    status: text("status").notNull().default("joined"),
    deliveryMethod: text("delivery_method").notNull(),
    deliveryAddress: text("delivery_address").notNull().default(""),
    contactName: text("contact_name").notNull(),
    contactPhone: text("contact_phone").notNull(),
    comment: text("comment").notNull().default(""),
    paymentReportedAt: timestamp("payment_reported_at", { withTimezone: true }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("orders_campaign_idx").on(t.campaignId), index("orders_user_idx").on(t.userId)],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: serial("id").primaryKey(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    itemId: integer("item_id").references(() => campaignItems.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    variant: text("variant").notNull().default(""),
    quantity: integer("quantity").notNull(),
    unitPrice: integer("unit_price").notNull(),
    total: integer("total").notNull(),
    weightGrams: integer("weight_grams").notNull().default(0),
  },
  (t) => [index("order_items_order_idx").on(t.orderId)],
);

export const favorites = pgTable(
  "favorites",
  {
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    campaignId: integer("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.campaignId] })],
);

export const addresses = pgTable("addresses", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  kind: text("kind").notNull().default("post"),
  value: text("value").notNull(),
});

export const notifications = pgTable(
  "notifications",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("order"),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    link: text("link"),
    channels: text("channels").notNull().default("site"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notifications_user_idx").on(t.userId)],
);

export const supportTickets = pgTable("support_tickets", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  orderNumber: text("order_number"),
  subject: text("subject").notNull(),
  message: text("message").notNull(),
  status: text("status").notNull().default("open"),
  reply: text("reply"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const auditLogs = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  actorId: integer("actor_id").references(() => users.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: text("entity_id").notNull().default(""),
  details: text("details").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type Campaign = typeof campaigns.$inferSelect;
export type Product = typeof products.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type CampaignSection = typeof campaignSections.$inferSelect;
export type CampaignItem = typeof campaignItems.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
export type Brand = typeof brands.$inferSelect;
export type BrandCategory = typeof brandCategories.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Banner = typeof banners.$inferSelect;
