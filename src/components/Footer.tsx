import Link from "next/link";
import { Logo } from "./Header";

export default function Footer() {
  return (
    <footer className="mt-16 px-3 pb-3">
      <div className="container-x glass grid gap-10 rounded-[28px] px-6 py-10 md:grid-cols-4 md:px-10 md:py-12">
        <div className="md:col-span-1">
          <Logo />
          <p className="mt-3 text-sm text-muted">Интернет-магазин совместной закупки: стоп при наборе 15 кг, доставка до организатора — 35 дней после стопа. Цена уже включает комиссию 10%.</p>
        </div>
        <div>
          <h4 className="serif mb-3 text-base font-bold">Покупателям</h4>
          <ul className="space-y-2 text-sm">
            <li><Link href="/catalog" className="hover:text-olive">Каталог товаров</Link></li>
            <li><Link href="/campaigns" className="hover:text-olive">Закупки</Link></li>
            <li><Link href="/cart" className="hover:text-olive">Корзина</Link></li>
            <li><Link href="/how-it-works" className="hover:text-olive">Как это работает</Link></li>
            <li><Link href="/delivery" className="hover:text-olive">Доставка и получение</Link></li>
            <li><Link href="/payment" className="hover:text-olive">Оплата и возврат</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="serif mb-3 text-base font-bold">Помощь</h4>
          <ul className="space-y-2 text-sm">
            <li><Link href="/faq" className="hover:text-olive">Вопросы и ответы</Link></li>
            <li><Link href="/contacts" className="hover:text-olive">Контакты</Link></li>
            <li><Link href="/account/support" className="hover:text-olive">Обращение в поддержку</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="serif mb-3 text-base font-bold">Документы</h4>
          <ul className="space-y-2 text-sm">
            <li><Link href="/privacy" className="hover:text-olive">Политика обработки персональных данных</Link></li>
            <li><Link href="/offer" className="hover:text-olive">Публичная оферта</Link></li>
          </ul>
        </div>
      </div>
      <div className="container-x pb-3 text-center text-xs text-muted">© {new Date().getFullYear()} Сообща. Все цены указаны в рублях.</div>
    </footer>
  );
}
