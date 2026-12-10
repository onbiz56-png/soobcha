import type { DefaultCampaignTerms } from "@/db/schema";

export const MAX_PRODUCT_IMAGES = 15;

export const CAMPAIGN_STATUSES = {
  draft: "Черновик",
  scheduled: "Запланирована",
  open: "Сбор открыт",
  goal_reached: "Цель набрана",
  supplier: "Закупка у поставщика",
  in_transit: "В пути",
  ready: "Готова к получению",
  completed: "Завершена",
  cancelled: "Отменена",
} as const;
export type CampaignStatus = keyof typeof CAMPAIGN_STATUSES;

export const ORDER_STATUSES = {
  joined: "Участие подтверждено",
  awaiting_payment: "Ожидает оплаты",
  paid: "Оплачен",
  handed_to_supplier: "Передан поставщику",
  in_transit: "В пути",
  ready: "Готов к получению",
  received: "Получен",
  cancelled: "Отменён",
  refund_pending: "Возврат оформляется",
  refunded: "Возвращён",
} as const;
export type OrderStatus = keyof typeof ORDER_STATUSES;

/** Статусы, которые не учитываются в прогрессе закупки */
export const EXCLUDED_ORDER_STATUSES = ["cancelled", "refund_pending", "refunded"] as const;

export const ORDER_TIMELINE: OrderStatus[] = [
  "joined",
  "awaiting_payment",
  "paid",
  "handed_to_supplier",
  "in_transit",
  "ready",
  "received",
];

export const TIMELINE_LABELS: Record<string, string> = {
  joined: "Участие подтверждено",
  awaiting_payment: "Ожидает оплаты",
  paid: "Оплачен",
  handed_to_supplier: "Передан поставщику",
  in_transit: "В пути",
  ready: "Готов к получению",
  received: "Получен",
};

export const DELIVERY_METHODS = {
  pickup: "Самовывоз",
  pvz: "Пункт выдачи",
  post: "Почта России",
  tk: "Транспортная компания",
} as const;
export type DeliveryMethod = keyof typeof DELIVERY_METHODS;

export const GOAL_TYPES = {
  amount: "Сумма заказов (₽)",
  orders: "Количество заказов",
  units: "Количество единиц товара",
  weight: "Вес (граммы, стоп по весу)",
} as const;
export type GoalType = keyof typeof GOAL_TYPES;

export const SHOP_SETTINGS_KEY = "shop_settings";

export type ShopSettings = {
  commissionPercent: number; // комиссия организатора, уже включена в цену
  minWeightKg: number; // стоп по весу, кг
  deliveryDays: number; // дней от стопа до доставки до организатора
};

export const DEFAULT_SHOP_SETTINGS: ShopSettings = {
  commissionPercent: 10,
  minWeightKg: 15,
  deliveryDays: 35,
};

export const ROLES = {
  buyer: "Покупатель",
  organizer: "Организатор",
  admin: "Администратор",
} as const;

export const DEFAULT_PAYMENT_TEXT =
  "Реквизиты для оплаты вам направит организатор в ближайшее время. Оплатите заказ и нажмите «Я оплатил(а)» в личном кабинете.";

export const DEFAULT_TERMS_KEY = "default_campaign_terms";

export const FALLBACK_CAMPAIGN_TERMS: DefaultCampaignTerms = {
  deliveryMethods: ["pickup", "pvz", "post", "tk"],
  deliveryInfo: "",
  refundRules: "",
  estimatedDelivery: "",
  supplierInfo: "",
  paymentInstructions: DEFAULT_PAYMENT_TEXT,
  faq: [],
};
