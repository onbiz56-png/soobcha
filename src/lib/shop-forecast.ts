import "server-only";
import { getCampaignById, getRecentWeight, getStats } from "./campaigns";
import { forecastDelivery, type DeliveryForecast } from "./order-money";
import { getShopSettings } from "./shop-settings";

export type CampaignForecast = {
  forecast: DeliveryForecast;
  targetKg: number;
  deliveryDays: number;
};

/** Прогноз стопа и доставки для закупки (вариант 3) */
export async function getCampaignForecast(campaignId: number): Promise<CampaignForecast | null> {
  const [v, shop] = await Promise.all([getCampaignById(campaignId), getShopSettings()]);
  if (!v) return null;
  const { c } = v;
  const targetGrams = c.goalType === "weight" ? c.goalTarget : Math.round(shop.minWeightKg * 1000);
  const [statsMap, recent] = await Promise.all([getStats([c.id]), getRecentWeight(c.id, 7)]);
  const collected = statsMap.get(c.id)?.weight ?? 0;
  const forecast = forecastDelivery({
    collectedGrams: collected,
    targetGrams,
    recentGrams: recent,
    deliveryDays: shop.deliveryDays,
  });
  return { forecast, targetKg: targetGrams / 1000, deliveryDays: shop.deliveryDays };
}

/** Активная закупка для плашки: первая открытая, иначе первая запланированная */
export async function getActiveCampaignForBanner() {
  const { listPublicCampaigns } = await import("./campaigns");
  const open = await listPublicCampaigns({ status: "open", sort: "new", limit: 1 });
  if (open[0]) return open[0];
  const scheduled = await listPublicCampaigns({ status: "scheduled", sort: "new", limit: 1 });
  return scheduled[0] ?? null;
}
