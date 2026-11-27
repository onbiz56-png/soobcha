"use client";

import { useActionState, type ReactNode } from "react";

export type ActionState = { error?: string; ok?: string } | null;

export default function ActionForm({
  action,
  children,
  submit,
  className,
  submitClass,
  hideSubmit,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  children: ReactNode;
  submit: string;
  className?: string;
  submitClass?: string;
  hideSubmit?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className={className ?? "space-y-4"}>
      {children}
      {state?.error && (
        <p role="alert" className="rounded-xl bg-[#f3e3dd] px-4 py-3 text-sm text-[#8a3a28]">
          {state.error}
        </p>
      )}
      {state?.ok && <p className="rounded-xl bg-beige px-4 py-3 text-sm">{state.ok}</p>}
      {!hideSubmit && (
        <button type="submit" disabled={pending} className={submitClass ?? "btn btn-primary"}>
          {pending ? "Подождите…" : submit}
        </button>
      )}
    </form>
  );
}
