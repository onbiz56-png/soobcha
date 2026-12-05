import { EXCLUDED_ORDER_STATUSES, type CampaignStatus } from "./constants";

export type Stats = { amount: number; orders: number; units: number };

export function progressValue(c: Pick<{ goalType: string }, "goalType">, s: Stats) {
  return c.goalType === "orders" ? s.orders : c.goalType === "units" ? s.units : s.amount;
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
