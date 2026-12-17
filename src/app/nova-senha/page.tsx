"use client";
import { useFormState } from "react-dom";
import { updatePassword, type AuthState } from "@/app/auth/actions";
import { AuthShell, Field, FormMessage } from "@/components/AuthShell";
import { SubmitButton } from "@/components/SubmitButton";

export default function NewPasswordPage() {
  const [state, action] = useFormState<AuthState, FormData>(updatePassword, {});
  return (
    <AuthShell title="Nova senha">
      <form action={action} className="space-y-4">
        <Field label="Nova senha (mín. 8 caracteres)" name="password" type="password" minLength={8} required />
        <FormMessage {...state} />
        <SubmitButton>Salvar senha</SubmitButton>
      </form>
    </AuthShell>
  );
}
