import Link from "next/link";

export function NoShop({ title }: { title: string }) {
  return (
    <>
      <h1 className="font-display text-[30px] font-bold">{title}</h1>
      <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-line-strong bg-white p-8">
        <h2 className="text-lg font-semibold">Conecte sua loja Shopee para começar</h2>
        <p className="max-w-lg text-sm leading-relaxed text-ink-3">
          Depois da autorização, importamos produtos com fotos, pedidos, repasses e Shopee Ads. Leva poucos minutos.
        </p>
        <Link href="/painel/conexao" className="btn-brand">
          Conectar Shopee
        </Link>
      </div>
    </>
  );
}
