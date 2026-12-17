import Link from "next/link";
import { Logo } from "@/components/Logo";
import { APP_NAME, PLAN_PRICE, TRIAL_DAYS } from "@/lib/brand";

const features = [
  {
    title: "Lucro real de cada pedido",
    text: "Comissão, taxa de serviço, frete e ajustes vêm do repasse da própria Shopee. Você vê quanto sobrou de verdade, não uma estimativa.",
    icon: <path d="M4 17l5-5 4 4 7-8" />,
  },
  {
    title: "Shopee Ads com ROAS de equilíbrio",
    text: "Gasto, vendas e ROAS por campanha, com o ROAS mínimo de cada produto. Saiba quais campanhas dão prejuízo e quais merecem mais orçamento.",
    icon: (
      <>
        <path d="M3 11l14-6v14L3 13z" />
        <path d="M7 13v5h3" />
      </>
    ),
  },
  {
    title: "Custo por SKU, com histórico",
    text: "Produtos, variações e fotos importados automaticamente. Cadastre o custo uma vez; pedidos antigos mantêm o custo da época.",
    icon: (
      <>
        <path d="M20 12l-8 8-9-9V3h8z" />
        <circle cx="7.5" cy="7.5" r="1.5" />
      </>
    ),
  },
  {
    title: "DRE do mês pronto",
    text: "Receita, cancelamentos, devoluções, custos, impostos, Ads e despesas fixas num demonstrativo comparado com o mês anterior.",
    icon: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  },
];

const faqs = [
  {
    q: "Preciso informar minha senha da Shopee?",
    a: "Não. A conexão é feita pela autorização oficial da Shopee Open Platform: você entra na Shopee, aprova o acesso e volta. Pode revogar quando quiser.",
  },
  {
    q: "De onde vêm comissão e taxas?",
    a: "Do repasse (escrow) que a Shopee calcula para cada pedido. Enquanto o repasse não sai, usamos a taxa média real da sua loja e atualizamos depois.",
  },
  {
    q: "Funciona com Shopee Ads?",
    a: "Sim. Gasto diário, campanhas de produto, vendas atribuídas e ROAS são sincronizados a cada hora.",
  },
  {
    q: "E se eu tiver mais de uma loja?",
    a: "Você pode conectar várias lojas na mesma conta e alternar entre elas no painel.",
  },
];

export default function Landing() {
  return (
    <div className="min-h-screen bg-paper">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="flex items-center gap-2">
          <a href="#precos" className="hidden px-3 text-sm font-medium text-ink-2 hover:text-ink sm:inline">
            Preços
          </a>
          <a href="#faq" className="hidden px-3 text-sm font-medium text-ink-2 hover:text-ink sm:inline">
            Dúvidas
          </a>
          <Link href="/login" className="btn-light">
            Entrar
          </Link>
          <Link href="/cadastro" className="btn-brand">
            Testar grátis
          </Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-6 pb-16 pt-10 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <span className="inline-block rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-dark">
              Para vendedores da Shopee
            </span>
            <h1 className="mt-4 font-display text-4xl font-bold leading-[1.1] sm:text-5xl">
              Saiba quanto você <span className="text-brand">lucra de verdade</span> em cada venda.
            </h1>
            <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-ink-3">
              O {APP_NAME} conecta na sua loja Shopee e junta pedidos, repasses, custos e Shopee Ads num painel só.
              Comissão e taxas reais, lucro por hora, ROAS de equilíbrio e DRE do mês.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/cadastro" className="btn-brand px-5 py-3 text-[15px]">
                Começar teste de {TRIAL_DAYS} dias
              </Link>
              <a href="#como-funciona" className="btn-light px-5 py-3 text-[15px]">
                Como funciona
              </a>
            </div>
            <p className="mt-3 text-xs text-ink-3">Sem cartão de crédito. Conecta em menos de 2 minutos.</p>
          </div>

          {/* Prévia do painel */}
          <div className="rounded-[22px] border border-line bg-white p-4 shadow-[0_20px_60px_-30px_rgba(0,0,0,0.25)]">
            <div className="grid grid-cols-2 gap-4 rounded-2xl bg-ink p-5 text-white">
              <div>
                <div className="text-xs text-[#BDBDB6]">Lucro líquido (após Ads)</div>
                <div className="mt-1 font-display text-3xl font-bold text-ok-neon">R$ 1.778</div>
                <div className="text-xs text-[#BDBDB6]">20,0% da receita</div>
              </div>
              <div>
                <div className="text-xs text-[#BDBDB6]">ROAS da loja</div>
                <div className="mt-1 font-display text-3xl font-bold">4,05</div>
                <div className="text-xs text-[#BDBDB6]">equilíbrio: 3,1</div>
              </div>
            </div>
            <div className="mt-4 space-y-2.5 px-1 text-[13px]">
              {[
                ["Comissão + taxas Shopee", "38,5%"],
                ["Custo dos produtos", "26,3%"],
                ["Shopee Ads", "6,9%"],
                ["Impostos", "6,0%"],
              ].map(([l, v]) => (
                <div key={l} className="flex justify-between border-b border-line-soft pb-2.5">
                  <span className="text-ink-2">{l}</span>
                  <b>{v}</b>
                </div>
              ))}
              <div className="flex justify-between pt-1 font-semibold text-ok">
                <span>Sobra de cada R$ 100</span>
                <span>R$ 20,00</span>
              </div>
            </div>
            <p className="mt-3 px-1 text-[11px] text-ink-4">Valores ilustrativos.</p>
          </div>
        </section>

        <section className="border-y border-line bg-white">
          <div className="mx-auto grid max-w-6xl gap-6 px-6 py-14 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((f) => (
              <div key={f.title}>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand-dark">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    {f.icon}
                  </svg>
                </span>
                <h3 className="mt-4 text-[15px] font-semibold">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-3">{f.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="como-funciona" className="mx-auto max-w-6xl px-6 py-16">
          <h2 className="font-display text-3xl font-bold">Pronto em 3 passos</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {[
              ["1", "Crie sua conta", "E-mail e senha. Seu teste de " + TRIAL_DAYS + " dias começa na hora."],
              ["2", "Autorize a Shopee", "Login oficial da Shopee. Puxamos produtos, fotos, pedidos, repasses e Ads."],
              ["3", "Informe os custos", "Digite ou importe uma planilha com o custo de cada SKU. Pronto: lucro real."],
            ].map(([n, t, d]) => (
              <div key={n} className="rounded-2xl border border-line bg-white p-6">
                <div className="font-display text-3xl font-bold text-brand">{n}</div>
                <h3 className="mt-2 font-semibold">{t}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-3">{d}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="precos" className="bg-ink py-16 text-white">
          <div className="mx-auto max-w-6xl px-6">
            <h2 className="font-display text-3xl font-bold">Um plano, tudo incluso</h2>
            <div className="mt-8 max-w-md rounded-[22px] bg-white p-7 text-ink">
              <div className="text-sm font-semibold text-brand-dark">Plano Pro</div>
              <div className="mt-2 flex items-end gap-1">
                <span className="font-display text-5xl font-bold">{PLAN_PRICE}</span>
                <span className="pb-2 text-ink-3">/mês por loja</span>
              </div>
              <ul className="mt-5 space-y-2 text-sm text-ink-2">
                {[
                  "Pedidos e repasses sincronizados automaticamente",
                  "Shopee Ads por campanha e ROAS de equilíbrio",
                  "Custos por SKU com histórico",
                  "DRE mensal com despesas fixas",
                  "Exportação CSV e PDF",
                ].map((i) => (
                  <li key={i} className="flex gap-2">
                    <span className="text-ok">✓</span>
                    {i}
                  </li>
                ))}
              </ul>
              <Link href="/cadastro" className="btn-brand mt-6 w-full py-3 text-[15px]">
                Testar {TRIAL_DAYS} dias grátis
              </Link>
            </div>
          </div>
        </section>

        <section id="faq" className="mx-auto max-w-3xl px-6 py-16">
          <h2 className="font-display text-3xl font-bold">Dúvidas frequentes</h2>
          <div className="mt-6 divide-y divide-line rounded-2xl border border-line bg-white">
            {faqs.map((f) => (
              <details key={f.q} className="group p-5">
                <summary className="cursor-pointer list-none font-semibold">
                  <span className="mr-2 inline-block text-brand transition group-open:rotate-45">+</span>
                  {f.q}
                </summary>
                <p className="mt-2 pl-5 text-sm leading-relaxed text-ink-3">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-6 text-xs text-ink-3">
          <span>
            © {new Date().getFullYear()} {APP_NAME}. Shopee é marca de seus respectivos donos; o {APP_NAME} não é afiliado à Shopee.
          </span>
          <span className="flex gap-4">
            <Link href="/privacidade">Privacidade</Link>
            <Link href="/termos">Termos</Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
