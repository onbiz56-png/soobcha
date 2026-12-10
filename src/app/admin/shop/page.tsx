import { saveShopSettingsAction } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { getShopSettings } from "@/lib/shop-settings";
import ActionForm from "@/components/ActionForm";

export const dynamic = "force-dynamic";

export default async function AdminShopPage() {
  await requireAdmin();
  const shop = await getShopSettings();

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-3xl md:text-4xl">Настройки магазина</h1>
        <p className="mt-1 text-sm text-muted">
          Комиссия уже включена в цену товара. Стоп закупки — при наборе веса, доставка до организатора — через указанное число дней после стопа.
        </p>
      </div>

      <ActionForm action={saveShopSettingsAction} submit="Сохранить настройки" className="card space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="commissionPercent">
              Комиссия организатора, %
            </label>
            <input id="commissionPercent" name="commissionPercent" type="number" step="0.1" min={0} max={50} defaultValue={shop.commissionPercent} required className="input" />
            <p className="hint">Уже в цене. Показывается в корзине как расшифровка.</p>
          </div>
          <div>
            <label className="label" htmlFor="minWeightKg">
              Стоп по весу, кг
            </label>
            <input id="minWeightKg" name="minWeightKg" type="number" step="0.1" min={0.1} max={1000} defaultValue={shop.minWeightKg} required className="input" />
            <p className="hint">Например: 15. Для закупок с целью «Вес» цель задаётся в граммах в форме закупки.</p>
          </div>
          <div>
            <label className="label" htmlFor="deliveryDays">
              Дней до доставки после стопа
            </label>
            <input id="deliveryDays" name="deliveryDays" type="number" min={0} max={365} defaultValue={shop.deliveryDays} required className="input" />
            <p className="hint">Ориентировочная доставка до организатора = стоп + дни.</p>
          </div>
        </div>
        <div className="rounded-xl bg-beige/60 p-4 text-sm">
          <p className="font-semibold">Как считается прогноз (вариант 3)</p>
          <p className="mt-1 text-muted">
            Скорость = вес за последние 7 дней / 7. Прогноз стопа = сегодня + осталось / скорость. Доставка = прогноз стопа + дни выше. Если за 7 дней собралось меньше 1 кг — дату не показываем, только правило.
          </p>
        </div>
      </ActionForm>
    </div>
  );
}
