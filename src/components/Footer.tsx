import Link from "next/link";
import { Logo } from "./Header";

export default function Footer() {
  return (
    <footer className="mt-20 border-t border-line bg-beige/50">
      <div className="container-x grid gap-10 py-12 md:grid-cols-4">
        <div className="md:col-span-1">
          <Logo />
          <p className="mt-3 text-sm text-muted">Интернет-магазин совместной закупки: стоп при наборе 15 кг, доставка до организатора — 35 дней после стопа. Цена уже включает комиссию 10%.</p>
        </div>
        <div>
          <h4 className="serif mb-3 text-lg">Покупателям</h4>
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
          <h4 className="serif mb-3 text-lg">Помощь</h4>
          <ul className="space-y-2 text-sm">
            <li><Link href="/faq" className="hover:text-olive">Вопросы и ответы</Link></li>
            <li><Link href="/contacts" className="hover:text-olive">Контакты</Link></li>
            <li><Link href="/account/support" className="hover:text-olive">Обращение в поддержку</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="serif mb-3 text-lg">Документы</h4>
          <ul className="space-y-2 text-sm">
            <li><Link href="/privacy" className="hover:text-olive">Политика обработки персональных данных</Link></li>
            <li><Link href="/offer" className="hover:text-olive">Публичная оферта</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-line py-4 text-center text-xs text-muted">© {new Date().getFullYear()} Сообща. Все цены указаны в рублях.</div>
    </footer>
  );
}
