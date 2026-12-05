import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { loginAction } from "@/app/actions/auth";
import { getUser } from "@/lib/auth";
import { safeLocalPath } from "@/lib/redirects";
import ActionForm from "@/components/ActionForm";

export const metadata: Metadata = { title: "Вход", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const requestedNext = (await searchParams).next ?? "";
  const next = safeLocalPath(requestedNext, "");
  if (await getUser()) redirect(next || "/account");
  return (
    <div className="container-x grid place-items-center py-12">
      <div className="card w-full max-w-md p-6 md:p-8">
        <h1 className="text-3xl">Вход</h1>
        <p className="mt-1 text-sm text-muted">Войдите, чтобы участвовать в закупках и следить за заказами.</p>
        <ActionForm action={loginAction} submit="Войти" submitClass="btn btn-primary w-full" className="mt-6 space-y-4">
          <input type="hidden" name="next" value={next} />
          <div>
            <label className="label" htmlFor="email">Электронная почта</label>
            <input id="email" name="email" type="email" required autoComplete="email" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="password">Пароль</label>
            <input id="password" name="password" type="password" required autoComplete="current-password" className="input" />
          </div>
        </ActionForm>
        <p className="mt-6 text-center text-sm text-muted">
          Нет аккаунта?{" "}
          <Link href={`/register${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-olive hover:underline">Зарегистрироваться</Link>
        </p>
      </div>
    </div>
  );
}
