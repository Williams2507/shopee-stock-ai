"use client";
import Link from "next/link";
import { useFormState } from "react-dom";
import { requestReset, type AuthState } from "@/app/auth/actions";
import { AuthShell, Field, FormMessage } from "@/components/AuthShell";
import { SubmitButton } from "@/components/SubmitButton";

export default function RecoverPage() {
  const [state, action] = useFormState<AuthState, FormData>(requestReset, {});
  return (
    <AuthShell title="Recuperar senha" subtitle="Enviamos um link para o seu e-mail." footer={<Link href="/login">Voltar para o login</Link>}>
      <form action={action} className="space-y-4">
        <Field label="E-mail" name="email" type="email" required />
        <FormMessage {...state} />
        <SubmitButton>Enviar link</SubmitButton>
      </form>
    </AuthShell>
  );
}
