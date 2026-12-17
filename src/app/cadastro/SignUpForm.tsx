"use client";
import { useFormState } from "react-dom";
import { signUp, type AuthState } from "@/app/auth/actions";
import { Field, FormMessage } from "@/components/AuthShell";
import { SubmitButton } from "@/components/SubmitButton";

export function SignUpForm() {
  const [state, action] = useFormState<AuthState, FormData>(signUp, {});
  return (
    <form action={action} className="space-y-4">
      <Field label="Seu nome" name="name" autoComplete="name" required />
      <Field label="E-mail" name="email" type="email" autoComplete="email" required />
      <Field label="Senha (mín. 8 caracteres)" name="password" type="password" autoComplete="new-password" minLength={8} required />
      <FormMessage {...state} />
      <SubmitButton>Criar conta grátis</SubmitButton>
    </form>
  );
}
