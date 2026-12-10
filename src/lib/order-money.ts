import { EXCLUDED_ORDER_STATUSES, type CampaignStatus } from "./constants";

export type Stats = { amount: number; orders: number; units: number; weight: number };

export function progressValue(c: Pick<{ goalType: string }, "goalType">, s: Stats) {
  return c.goalType === "orders" ? s.orders : c.goalType === "units" ? s.units : c.goalType === "weight" ? s.weight : s.amount;
}

export function orderCountsTowardGoal(status: string) {
  return !(EXCLUDED_ORDER_STATUSES as readonly string[]).includes(status);
}

export function canRequestPayments(status: CampaignStatus) {
  return status === "goal_reached";
}

/** Меняет статус только на этапе сбора: логистику и завершённые закупки не откатываем. */
export function nextCollectionStatus(status: CampaignStatus, goalReached: boolean): CampaignStatus {
  if (status === "open" && goalReached) return "goal_reached";
  if (status === "goal_reached" && !goalReached) return "open";
  return status;
}

export type DeliveryForecast = {
  /** Есть ли прогноз по скорости (вариант 3) */
  hasForecast: boolean;
  /** Цель по весу, граммы */
  targetGrams: number;
  /** Собрано, граммы */
  collectedGrams: number;
  /** Скорость сбора, грамм/день (за последние 7 дней) */
  velocityPerDay: number;
  /** Прогноз даты стопа (если есть) */
  stopDate: Date | null;
  /** Прогноз даты доставки до организатора (если есть) */
  deliveryDate: Date | null;
  /** Стоп уже собран */
  reached: boolean;
};

const DAY = 86400000;

/**
 * Прогноз стопа и доставки (вариант 3):
 * скорость = вес за последние 7 дней / 7; стоп = сегодня + осталось/скорость; доставка = стоп + deliveryDays.
 * Если за 7 дней собралось меньше 1 кг — прогноза нет (показываем только правило).
 */
export function forecastDelivery(opts: {
  collectedGrams: number;
  targetGrams: number;
  recentGrams: number; // вес за последние 7 дней
  deliveryDays: number;
  now?: Date;
}): DeliveryForecast {
  const now = opts.now ?? new Date();
  const targetGrams = Math.max(1, Math.round(opts.targetGrams));
  const collectedGrams = Math.max(0, Math.round(opts.collectedGrams));
  const recentGrams = Math.max(0, Math.round(opts.recentGrams));
  const deliveryDays = Math.max(0, Math.round(opts.deliveryDays));
  const velocityPerDay = recentGrams / 7;
  const reached = collectedGrams >= targetGrams;

  if (reached) {
    const deliveryDate = new Date(now.getTime() + deliveryDays * DAY);
    return { hasForecast: true, targetGrams, collectedGrams, velocityPerDay, stopDate: now, deliveryDate, reached: true };
  }
  // Мало данных — честно без даты
  if (recentGrams < 1000 || velocityPerDay <= 0) {
    return { hasForecast: false, targetGrams, collectedGrams, velocityPerDay, stopDate: null, deliveryDate: null, reached: false };
  }
  const daysLeft = Math.ceil((targetGrams - collectedGrams) / velocityPerDay);
  const stopDate = new Date(now.getTime() + daysLeft * DAY);
  const deliveryDate = new Date(stopDate.getTime() + deliveryDays * DAY);
  return { hasForecast: true, targetGrams, collectedGrams, velocityPerDay, stopDate, deliveryDate, reached: false };
}
