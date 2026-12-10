import Link from "next/link";
import type { User } from "@/db/schema";
import CartBadge from "./CartBadge";

export function Logo() {
  return (
    <Link href="/" className="serif flex items-center gap-2 text-xl text-ink md:text-2xl">
      <span className="relative grid h-9 w-9 place-items-center rounded-2xl bg-gradient-to-br from-[#007AFF] via-[#7A6BEA] to-[#AF52DE] text-base text-white shadow-[0_8px_20px_rgba(0,122,255,0.3)]">
        <span className="absolute inset-[1px] rounded-[14px] border border-white/40" />
        С
      </span>
      Сообща
    </Link>
  );
}

const icon = "h-5 w-5";

export default function Header({ user, unread }: { user: User | null; unread: number }) {
  const staff = user && (user.role === "admin" || user.role === "organizer");
  return (
    <header className="sticky top-0 z-30 px-3 pt-3">
      <div className="container-x glass flex h-14 items-center gap-4 rounded-full px-3 md:mx-auto md:h-16 md:gap-8 md:px-5">
        <Logo />
        <nav className="hidden items-center gap-6 text-sm font-medium md:flex">
          <Link href="/catalog" className="hover:text-olive">
            Каталог
          </Link>
          <Link href="/campaigns" className="hover:text-olive">
            Закупки
          </Link>
          <Link href="/brands" className="hover:text-olive">
            Бренды
          </Link>
          <Link href="/how-it-works" className="hover:text-olive">
            Как это работает
          </Link>
        </nav>
        <form action="/catalog" className="ml-auto hidden max-w-xs flex-1 md:block">
          <input name="q" type="search" placeholder="Поиск товаров" aria-label="Поиск" className="input !min-h-10 !rounded-full !border-white/80 !py-1.5 text-sm" />
        </form>
        <div className="ml-auto flex items-center gap-1 md:ml-0">
          {staff && (
            <Link href="/admin" className="btn btn-outline btn-sm mr-1 hidden sm:inline-flex">
              Админ-панель
            </Link>
          )}
          <CartBadge />
          <Link href="/favorites" aria-label="Избранное" className="hidden h-10 w-10 place-items-center rounded-full transition hover:bg-white/70 md:grid">
            <svg className={icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
              <path d="M12 21s-7.500-4.600-9.500-9.200C1 8.300 3 5 6.300 5c2 0 3.600 1.100 5.700 3.300C14.100 6.100 15.700 5 17.700 5 21 5 23 8.300 21.500 11.800 19.500 16.400 12 21 12 21z" />
            </svg>
          </Link>
          <Link href="/account/orders" aria-label="Мои заказы" className="hidden h-10 w-10 place-items-center rounded-full transition hover:bg-white/70 md:grid">
            <svg className={icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
              <path d="M5 7h14l-1 12H6L5 7z" />
              <path d="M9 7a3 3 0 016 0" />
            </svg>
          </Link>
          {user ? (
            <Link href="/account" aria-label="Личный кабинет" className="relative flex h-10 items-center gap-2 rounded-full px-3 hover:bg-beige">
              <svg className={icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21c1-4 4-6 8-6s7 2 8 6" />
              </svg>
              <span className="hidden text-sm font-medium lg:inline">{user.name}</span>
              {unread > 0 && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-olive" />}
            </Link>
          ) : (
            <Link href="/login" className="btn btn-outline btn-sm">
              Войти
            </Link>
          )}
        </div>
      </div>
      <form action="/catalog" className="container-x mt-2 md:hidden">
        <input name="q" type="search" placeholder="Поиск товаров" aria-label="Поиск" className="input !min-h-10 !rounded-full text-sm" />
      </form>
    </header>
  );
}
