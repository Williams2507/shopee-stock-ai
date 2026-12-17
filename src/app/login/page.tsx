import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Entrar" };

export default function LoginPage({ searchParams }: { searchParams: { next?: string } }) {
  return (
    <AuthShell
      title="Entrar"
      subtitle="Acesse o painel da sua loja."
      footer={
        <>
          Ainda não tem conta? <Link href="/cadastro" className="font-semibold text-brand-dark">Teste grátis</Link>
        </>
      }
    >
      <LoginForm next={searchParams.next} />
    </AuthShell>
  );
}
