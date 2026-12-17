"use client";
import { useFormState } from "react-dom";
import Link from "next/link";
import { signIn, type AuthState } from "@/app/auth/actions";
import { Field, FormMessage } from "@/components/AuthShell";
import { SubmitButton } from "@/components/SubmitButton";

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useFormState<AuthState, FormData>(signIn, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next || "/painel"} />
      <Field label="E-mail" name="email" type="email" autoComplete="email" required />
      <Field label="Senha" name="password" type="password" autoComplete="current-password" required />
      <FormMessage {...state} />
      <SubmitButton>Entrar</SubmitButton>
      <Link href="/recuperar" className="block text-center text-[13px] text-ink-3">
        Esqueci minha senha
      </Link>
    </form>
  );
}
