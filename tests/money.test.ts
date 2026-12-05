import assert from "node:assert/strict";
import test from "node:test";
import { EXCLUDED_ORDER_STATUSES, ORDER_STATUSES } from "../src/lib/constants";
import { canRequestPayments, nextCollectionStatus, orderCountsTowardGoal, progressValue } from "../src/lib/order-money";

test("прогресс считается по сумме, числу заказов или единиц", () => {
  const stats = { amount: 12500, orders: 3, units: 7 };
  assert.equal(progressValue({ goalType: "amount" }, stats), 12500);
  assert.equal(progressValue({ goalType: "orders" }, stats), 3);
  assert.equal(progressValue({ goalType: "units" }, stats), 7);
});

test("отменённые и возвращённые заказы не учитываются в деньгах и прогрессе", () => {
  for (const status of Object.keys(ORDER_STATUSES)) {
    assert.equal(orderCountsTowardGoal(status), !EXCLUDED_ORDER_STATUSES.includes(status as never), status);
  }
  for (const status of ["cancelled", "refund_pending", "refunded"]) {
    assert.equal(orderCountsTowardGoal(status), false, status);
  }
});

test("реквизиты можно рассылать только при достигнутой цели", () => {
  for (const status of ["draft", "scheduled", "open", "supplier", "in_transit", "ready", "completed", "cancelled"] as const) {
    assert.equal(canRequestPayments(status), false, status);
  }
  assert.equal(canRequestPayments("goal_reached"), true);
});

test("достижение цели переводит открытый сбор в goal_reached", () => {
  assert.equal(nextCollectionStatus("open", true), "goal_reached");
  assert.equal(nextCollectionStatus("open", false), "open");
});

test("отмена заказа повторно открывает сбор, если цель стала ненабранной", () => {
  const goal = { goalType: "amount" };
  const beforeCancel = { amount: 12000, orders: 2, units: 4 };
  const afterCancel = { amount: 7000, orders: 1, units: 2 };
  const target = 10000;

  assert.equal(progressValue(goal, beforeCancel) >= target, true);
  assert.equal(nextCollectionStatus("goal_reached", progressValue(goal, afterCancel) >= target), "open");
  assert.equal(nextCollectionStatus("goal_reached", true), "goal_reached");
});

test("цели по заказам и единицам тоже перепроверяются после отмены", () => {
  assert.equal(nextCollectionStatus("goal_reached", progressValue({ goalType: "orders" }, { amount: 0, orders: 1, units: 5 }) >= 2), "open");
  assert.equal(nextCollectionStatus("goal_reached", progressValue({ goalType: "units" }, { amount: 0, orders: 1, units: 5 }) >= 6), "open");
  assert.equal(nextCollectionStatus("goal_reached", progressValue({ goalType: "units" }, { amount: 0, orders: 1, units: 5 }) >= 5), "goal_reached");
});

test("логистика, завершение и отмена закупки не откатываются автоматически", () => {
  for (const status of ["supplier", "in_transit", "ready", "completed", "cancelled", "draft", "scheduled"] as const) {
    assert.equal(nextCollectionStatus(status, false), status);
    assert.equal(nextCollectionStatus(status, true), status);
  }
});
