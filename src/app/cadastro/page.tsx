import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { TRIAL_DAYS } from "@/lib/brand";
import { SignUpForm } from "./SignUpForm";

export const metadata = { title: "Criar conta" };

export default function SignUpPage() {
  return (
    <AuthShell
      title="Criar conta"
      subtitle={`${TRIAL_DAYS} dias grátis, sem cartão.`}
      footer={
        <>
          Já tem conta? <Link href="/login" className="font-semibold text-brand-dark">Entrar</Link>
        </>
      }
    >
      <SignUpForm />
      <p className="mt-4 text-[11px] leading-relaxed text-ink-4">
        Ao criar a conta você concorda com os <Link href="/termos">Termos</Link> e a <Link href="/privacidade">Política de privacidade</Link>.
      </p>
    </AuthShell>
  );
}
