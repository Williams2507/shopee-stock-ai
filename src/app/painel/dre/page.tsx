import Link from "next/link";
import { getContext } from "@/lib/shop";
import { NoShop } from "@/components/NoShop";
import { PrintButton } from "@/components/PrintButton";
import { SubmitButton } from "@/components/SubmitButton";
import { addDays, brToday, capitalize, minYmd, monthName, monthShort, nextMonthStart, prevMonthStart, startOf, type Ymd } from "@/lib/dates";
import { adsTotals, calcOrder, fetchOrders, storeFeeRate, summarize, type Summary } from "@/lib/metrics";
import { minus, money, moneySigned, pct, safeDiv } from "@/lib/format";
import { addExpense, copyPreviousMonth, removeExpense } from "./actions";

export const metadata = { title: "Resultado (DRE)" };

interface Dre {
  s: Summary;
  ads: number;
  fixed: number;
  beforeAds: number;
  contribution: number;
  result: number;
}

export default async function DrePage({ searchParams }: { searchParams: { m?: string } }) {
  const { supabase, shop } = await getContext();
  if (!shop) return <NoShop title="Resultado do mês" />;

  const today = brToday();
  const currentMonth = today.slice(0, 8) + "01";
  const month: Ymd = /^\d{4}-\d{2}$/.test(searchParams.m ?? "") ? `${searchParams.m}-01` : currentMonth;
  const isOpen = month === currentMonth;
  const isFuture = month > currentMonth;
  const lastDay = addDays(nextMonthStart(month), -1);
  const toYmd = isOpen ? today : lastDay;
  const nDays = Number(toYmd.slice(8));

  const prev = prevMonthStart(month);
  const prevTo = isOpen ? minYmd(addDays(prev, nDays - 1), addDays(month, -1)) : addDays(month, -1);

  const feeRate = await storeFeeRate(supabase, shop.id);

  async function build(fromYmd: Ymd, toYmdIncl: Ymd, monthStart: Ymd, prorate: boolean): Promise<Dre> {
    const [orders, ads, { data: fx }] = await Promise.all([
      fetchOrders(supabase, shop!.id, startOf(fromYmd), startOf(addDays(toYmdIncl, 1))),
      adsTotals(supabase, shop!.id, fromYmd, toYmdIncl),
      supabase.from("fixed_expenses").select("amount").eq("shop_id", shop!.id).eq("month", monthStart),
    ]);
    const s = summarize(orders.map((o) => calcOrder(o, shop!, feeRate)));
    let fixed = (fx ?? []).reduce((a, b) => a + Number(b.amount), 0);
    if (prorate) {
      const total = Number(addDays(nextMonthStart(monthStart), -1).slice(8));
      fixed = (fixed * Number(toYmdIncl.slice(8))) / total;
    }
    const beforeAds = s.profit;
    const contribution = beforeAds - ads.expense;
    return { s, ads: ads.expense, fixed, beforeAds, contribution, result: contribution - fixed };
  }

  const [cur, cmp, { data: expenses }] = await Promise.all([
    build(month, toYmd, month, false),
    build(prev, prevTo, prev, isOpen),
    supabase.from("fixed_expenses").select("id, name, amount").eq("shop_id", shop.id).eq("month", month).order("created_at"),
  ]);

  const mNum = Number(month.slice(5, 7));
  const pNum = Number(prev.slice(5, 7));
  const rangeLabel = isOpen ? `1 a ${nDays}` : "mês fechado";
  const rev = cur.s.revenue;
  const share = (v: number) => pct(safeDiv(v, rev));

  type Line = { label: string; cur: number; prev: number; kind?: "total" | "result" | "ads"; neg?: boolean; noPct?: boolean };
  const lines: Line[] = [
    { label: "Receita bruta", cur: cur.s.grossAll, prev: cmp.s.grossAll, noPct: true },
    { label: "(−) Cancelamentos", cur: cur.s.cancelGross, prev: cmp.s.cancelGross, neg: true },
    { label: "(−) Devoluções", cur: cur.s.returnGross, prev: cmp.s.returnGross, neg: true },
    { label: `= Receita líquida (${cur.s.orders} pedidos)`, cur: rev, prev: cmp.s.revenue, kind: "total" },
    { label: "(−) Custo dos produtos", cur: cur.s.cost, prev: cmp.s.cost, neg: true },
    { label: "(−) Embalagens", cur: cur.s.packaging, prev: cmp.s.packaging, neg: true },
    { label: "(−) Comissão e taxas Shopee", cur: cur.s.fees, prev: cmp.s.fees, neg: true },
    { label: "(−) Frete pago pelo vendedor", cur: cur.s.shipping, prev: cmp.s.shipping, neg: true },
    { label: "(±) Ajustes da Shopee", cur: -cur.s.adjustments, prev: -cmp.s.adjustments, neg: true },
    { label: `(−) Impostos (${pct(shop.tax_rate)})`, cur: cur.s.tax, prev: cmp.s.tax, neg: true },
    { label: "= Margem antes de Ads", cur: cur.beforeAds, prev: cmp.beforeAds, kind: "total" },
    { label: "(−) Shopee Ads", cur: cur.ads, prev: cmp.ads, neg: true, kind: "ads" },
    { label: "= Margem de contribuição", cur: cur.contribution, prev: cmp.contribution, kind: "total" },
    { label: "(−) Despesas fixas", cur: cur.fixed, prev: cmp.fixed, neg: true },
    { label: "= Resultado do mês", cur: cur.result, prev: cmp.result, kind: "result" },
  ];

  const fmt = (l: Line, v: number) => (l.neg ? (v < 0 ? `+${money(-v)}` : minus(v)) : moneySigned(v));

  const parts = [
    { label: "Comissão Shopee", v: cur.s.fees, color: "#8E8E87" },
    { label: "Produto + emb.", v: cur.s.cost + cur.s.packaging, color: "#C9C9C2" },
    { label: "Impostos", v: cur.s.tax, color: "#5C5C56" },
    { label: "Ads", v: cur.ads, color: "#EE4D2D" },
    { label: "Ajustes/frete", v: Math.max(0, cur.s.shipping - cur.s.adjustments), color: "#E4E4DE" },
    { label: "Despesas fixas", v: cur.fixed, color: "#3A3A36" },
  ];
  const sobra = rev - parts.reduce((a, p) => a + p.v, 0);

  const prevParam = prev.slice(0, 7);
  const nextParam = nextMonthStart(month).slice(0, 7);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[13px] text-ink-3">
            {capitalize(monthName(mNum))} de {month.slice(0, 4)} · {rangeLabel}
            {isOpen ? " · mês aberto" : ""}
          </div>
          <h1 className="mt-1 font-display text-[30px] font-bold">Resultado do mês</h1>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <Link href={`/painel/dre?m=${prevParam}`} className="btn-light">‹ {capitalize(monthName(pNum))}</Link>
          {!isOpen && !isFuture ? (
            <Link href={`/painel/dre?m=${nextParam}`} className="btn-light">
              {capitalize(monthName(Number(nextParam.slice(5))))} ›
            </Link>
          ) : null}
          <PrintButton />
        </div>
      </div>

      <section className="flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-[2_1_560px] rounded-2xl border border-line bg-white p-5">
          <div className="overflow-x-auto">
            <table className="tbl min-w-[560px]">
              <thead>
                <tr>
                  <th className="w-[50%]">Linha</th>
                  <th className="text-right">% receita</th>
                  <th className="text-right">
                    {monthShort(pNum)} ({isOpen ? `1 a ${Number(prevTo.slice(8))}` : "mês"})
                  </th>
                  <th className="text-right">
                    {monthShort(mNum)} ({rangeLabel === "mês fechado" ? "mês" : rangeLabel})
                  </th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => {
                  const bg = l.kind === "result" ? "bg-ok-bg text-ok-dark" : l.kind === "total" ? "bg-paper-3" : "";
                  const bold = l.kind === "total" || l.kind === "result" ? "font-bold" : "";
                  const resultNeg = l.kind === "result" && l.cur < 0;
                  return (
                    <tr key={l.label}>
                      <td className={`${bg} ${bold} ${l.kind === "ads" ? "font-semibold text-brand-dark" : ""} ${resultNeg ? "!bg-brand-soft !text-brand-deep" : ""}`}>
                        {l.label}
                      </td>
                      <td className={`text-right ${bg} ${bold} ${l.kind ? "" : "text-ink-3"} ${resultNeg ? "!bg-brand-soft !text-brand-deep" : ""}`}>
                        {l.noPct ? "" : l.kind === "total" && l.label.startsWith("= Receita") ? "100%" : share(Math.abs(l.cur))}
                      </td>
                      <td className={`text-right text-ink-3 ${bg} ${resultNeg ? "!bg-brand-soft" : ""}`}>{fmt(l, l.prev)}</td>
                      <td className={`text-right ${bg} ${bold} ${l.kind === "ads" ? "font-semibold text-brand-dark" : ""} ${resultNeg ? "!bg-brand-soft !text-brand-deep" : ""}`}>
                        {fmt(l, l.cur)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-ink-3">
            Pedidos ainda não liquidados pela Shopee podem mudar até o fechamento.
            {isOpen ? " Despesas fixas do mês anterior aparecem proporcionais aos mesmos dias, para comparar." : ""}
            {cur.s.missingCostOrders ? ` ${cur.s.missingCostOrders} pedido(s) têm SKU sem custo cadastrado.` : ""}
          </p>
        </div>

        <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-3">
          <div className="rounded-2xl bg-ink p-5 text-white">
            <div className="text-[13px] text-[#BDBDB6]">Resultado do mês</div>
            <div className={`mt-1 font-display text-[34px] font-bold ${cur.result < 0 ? "text-brand-light" : "text-ok-neon"}`}>{moneySigned(cur.result)}</div>
            <div className="text-xs text-[#BDBDB6]">
              {pct(safeDiv(cur.result, rev))} da receita · {monthShort(pNum).toLowerCase()}: {moneySigned(cmp.result)}
            </div>
          </div>

          <div className="flex flex-col gap-2.5 rounded-2xl border border-line bg-white p-5">
            <h2 className="text-[15px] font-semibold">Para onde vai cada R$ 100 vendidos</h2>
            {rev > 0 ? (
              <>
                <div className="flex h-3.5 overflow-hidden rounded-[7px]" role="img" aria-label="Divisão da receita">
                  {parts.map((p) => (
                    <span key={p.label} style={{ width: `${Math.max(0, (p.v / rev) * 100)}%`, background: p.color }} />
                  ))}
                  <span style={{ width: `${Math.max(0, (sobra / rev) * 100)}%`, background: "#12A15B" }} />
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-xs text-ink-2">
                  {parts.filter((p) => p.v > 0).map((p) => (
                    <span key={p.label} className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-sm" style={{ background: p.color }} />
                      {p.label} {money((p.v / rev) * 100)}
                    </span>
                  ))}
                  <span className={`font-semibold ${sobra < 0 ? "text-brand-dark" : "text-ok"}`}>Sobra {moneySigned((sobra / rev) * 100)}</span>
                </div>
              </>
            ) : (
              <p className="text-[13px] text-ink-3">Sem vendas neste mês.</p>
            )}
          </div>

          <div className="no-print flex flex-col gap-3 rounded-2xl border border-dashed border-line-strong bg-white p-5">
            <h2 className="text-[15px] font-semibold">Despesas fixas de {monthName(mNum)}</h2>
            {expenses?.length ? (
              <ul className="divide-y divide-line-soft text-[13px]">
                {expenses.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-2 py-2">
                    <span>{e.name}</span>
                    <span className="flex items-center gap-2">
                      <b>{money(Number(e.amount))}</b>
                      <form action={removeExpense}>
                        <input type="hidden" name="shopId" value={shop.id} />
                        <input type="hidden" name="id" value={e.id} />
                        <button type="submit" className="text-ink-4 hover:text-brand-dark" aria-label={`Remover ${e.name}`}>✕</button>
                      </form>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] leading-relaxed text-ink-3">
                Pró-labore, contador, aluguel, ERP… Sem elas, o resultado ainda não é o lucro real.
              </p>
            )}
            <form action={addExpense} className="flex flex-wrap gap-2">
              <input type="hidden" name="shopId" value={shop.id} />
              <input type="hidden" name="month" value={month} />
              <input name="name" placeholder="Ex.: Contador" required className="input min-w-0 flex-[2_1_120px]" />
              <input name="amount" placeholder="R$ 0,00" inputMode="decimal" required className="input w-[100px] flex-[1_1_80px]" />
              <label className="flex w-full items-center gap-2 text-xs text-ink-3">
                <input type="checkbox" name="repeat" /> Repetir nos próximos 11 meses
              </label>
              <SubmitButton className="btn-brand">Adicionar despesa</SubmitButton>
            </form>
            {!expenses?.length ? (
              <form action={copyPreviousMonth}>
                <input type="hidden" name="shopId" value={shop.id} />
                <input type="hidden" name="month" value={month} />
                <input type="hidden" name="prev" value={prev} />
                <button type="submit" className="text-xs font-semibold text-ink-2 underline">Copiar despesas de {monthName(pNum)}</button>
              </form>
            ) : null}
          </div>
        </div>
      </section>
    </>
  );
}
