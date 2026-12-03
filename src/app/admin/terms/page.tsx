import { saveDefaultTermsAction } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { getDefaultCampaignTerms } from "@/lib/catalog";
import { DELIVERY_METHODS } from "@/lib/constants";
import ActionForm from "@/components/ActionForm";

export const dynamic = "force-dynamic";

export default async function AdminTermsPage() {
  await requireAdmin();
  const terms = await getDefaultCampaignTerms();

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-3xl md:text-4xl">Общие условия закупок</h1>
        <p className="mt-1 text-sm text-muted">
          Заполните эти условия один раз — они будут автоматически применяться ко всем новым и существующим закупкам, если в закупке не заданы индивидуальные правила.
        </p>
      </div>

      <ActionForm action={saveDefaultTermsAction} submit="Сохранить общие условия" className="card space-y-4 p-5">
        <div>
          <span className="label">Способы получения по умолчанию</span>
          <div className="flex flex-wrap gap-4">
            {Object.entries(DELIVERY_METHODS).map(([k, v]) => (
              <label key={k} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="deliveryMethods"
                  value={k}
                  defaultChecked={terms.deliveryMethods.includes(k)}
                  className="h-4 w-4 accent-[#73765d]"
                />{" "}
                {v}
              </label>
            ))}
          </div>
        </div>

        <div>
          <label className="label" htmlFor="deliveryInfo">Условия доставки</label>
          <textarea id="deliveryInfo" name="deliveryInfo" defaultValue={terms.deliveryInfo} rows={3} className="input" />
        </div>

        <div>
          <label className="label" htmlFor="estimatedDelivery">Ориентировочные сроки получения</label>
          <input
            id="estimatedDelivery"
            name="estimatedDelivery"
            defaultValue={terms.estimatedDelivery}
            className="input"
            placeholder="Например: 14–21 день после оплаты"
          />
        </div>

        <div>
          <label className="label" htmlFor="refundRules">Правила отмены и возврата</label>
          <textarea id="refundRules" name="refundRules" defaultValue={terms.refundRules} rows={3} className="input" />
        </div>

        <div>
          <label className="label" htmlFor="paymentInstructions">Реквизиты для оплаты по умолчанию</label>
          <textarea
            id="paymentInstructions"
            name="paymentInstructions"
            defaultValue={terms.paymentInstructions}
            rows={4}
            className="input"
          />
        </div>

        <div>
          <label className="label" htmlFor="supplierInfo">Об организаторе и поставщике</label>
          <textarea id="supplierInfo" name="supplierInfo" defaultValue={terms.supplierInfo} rows={3} className="input" />
        </div>

        <div>
          <label className="label" htmlFor="faq">Частые вопросы и ответы</label>
          <textarea
            id="faq"
            name="faq"
            defaultValue={terms.faq.map((f) => `${f.q} | ${f.a}`).join("\n")}
            rows={4}
            className="input"
          />
          <p className="hint">По одной паре в строке: «Вопрос | Ответ»</p>
        </div>
      </ActionForm>
    </div>
  );
}
