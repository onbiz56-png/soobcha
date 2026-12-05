import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { registerAction } from "@/app/actions/auth";
import { getUser } from "@/lib/auth";
import { safeLocalPath } from "@/lib/redirects";
import ActionForm from "@/components/ActionForm";

export const metadata: Metadata = { title: "Регистрация", robots: { index: false } };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const requestedNext = (await searchParams).next ?? "";
  const next = safeLocalPath(requestedNext, "");
  if (await getUser()) redirect(next || "/account");
  return (
    <div className="container-x grid place-items-center py-12">
      <div className="card w-full max-w-md p-6 md:p-8">
        <h1 className="text-3xl">Регистрация</h1>
        <p className="mt-1 text-sm text-muted">Создайте аккаунт, чтобы присоединяться к закупкам.</p>
        <ActionForm action={registerAction} submit="Создать аккаунт" submitClass="btn btn-primary w-full" className="mt-6 space-y-4">
          <input type="hidden" name="next" value={next} />
          <div>
            <label className="label" htmlFor="name">Имя</label>
            <input id="name" name="name" required autoComplete="name" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="email">Электронная почта</label>
            <input id="email" name="email" type="email" required autoComplete="email" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="phone">Телефон</label>
            <input id="phone" name="phone" type="tel" required autoComplete="tel" placeholder="+7 900 000-00-00" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="password">Пароль</label>
            <input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" className="input" />
            <p className="hint">Не короче 8 символов</p>
          </div>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" name="consent" className="mt-1 h-4 w-4 accent-[#73765d]" />
            <span>
              Согласен(на) на обработку персональных данных согласно <Link href="/privacy" target="_blank" className="text-olive underline">политике</Link> и принимаю{" "}
              <Link href="/offer" target="_blank" className="text-olive underline">оферту</Link>.
            </span>
          </label>
        </ActionForm>
        <p className="mt-6 text-center text-sm text-muted">
          Уже есть аккаунт?{" "}
          <Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-olive hover:underline">Войти</Link>
        </p>
      </div>
    </div>
  );
}
