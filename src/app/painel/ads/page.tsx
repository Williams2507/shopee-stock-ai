import Link from "next/link";
import { getContext } from "@/lib/shop";
import { NoShop } from "@/components/NoShop";
import { PeriodTabs } from "@/components/PeriodTabs";
import { BarsLine } from "@/components/Charts";
import { Kpi, Notice, Pill } from "@/components/Card";
import { BreakEven } from "./BreakEven";
import { daysBetween, getPeriod, shortDate, ymdOf } from "@/lib/dates";
import { adsTotals, calcOrder, fetchOrders, skuMetrics, storeFeeRate, summarize } from "@/lib/metrics";
import { money, moneySigned, num1, num2, pct, safeDiv } from "@/lib/format";

export const metadata = { title: "Shopee Ads" };

const OPTIONS = [
  { key: "7d", label: "7 dias" },
  { key: "mes", label: "Mês" },
  { key: "30d", label: "30 dias" },
];

const TYPE_LABEL: Record<string, string> = { search: "Pesquisa", discovery: "Descoberta", all: "Todas", auto: "Automática", manual: "Manual" };
const STATUS_LABEL: Record<string, string> = { ongoing: "Ativa", paused: "Pausada", ended: "Encerrada", scheduled: "Agendada", closed: "Encerrada", deleted: "Excluída" };

export default async function AdsPage({ searchParams }: { searchParams: { p?: string } }) {
  const { supabase, shop } = await getContext();
  if (!shop) return <NoShop title="Shopee Ads" />;

  const period = getPeriod(OPTIONS.some((o) => o.key === searchParams.p) ? searchParams.p : "mes");
  const days = daysBetween(period.fromYmd, period.toYmd);

  const [feeRate, orders, ads, skus, { data: campaigns }, { data: campDaily }] = await Promise.all([
    storeFeeRate(supabase, shop.id),
    fetchOrders(supabase, shop.id, period.from, period.to),
    adsTotals(supabase, shop.id, period.fromYmd, period.toYmd),
    skuMetrics(supabase, shop),
    supabase.from("ads_campaigns").select("*").eq("shop_id", shop.id),
    supabase
      .from("ads_campaign_daily")
      .select("campaign_id, expense, broad_gmv, broad_order")
      .eq("shop_id", shop.id)
      .gte("date", period.fromYmd)
      .lte("date", period.toYmd),
  ]);

  const calcs = orders.map((o) => calcOrder(o, shop, feeRate));
  const s = summarize(calcs);
  const storeMargin = s.revenue > 0 ? s.profit / s.revenue : 0;
  const breakEven = storeMargin > 0 ? 1 / storeMargin : null;
  const roas = ads.expense > 0 ? ads.broad_gmv / ads.expense : null;
  const afterAds = s.profit - ads.expense;

  // série diária: gasto e lucro após Ads
  const profitByDay = new Map<string, number>();
  for (const c of calcs) if (c.kind === "active") {
    const d = ymdOf(new Date(c.order.created_at));
    profitByDay.set(d, (profitByDay.get(d) ?? 0) + c.profit);
  }
  const bars = days.map((d) => ads.byDay.get(d) ?? 0);
  const line = days.map((d, i) => (profitByDay.get(d) ?? 0) - bars[i]);

  // margem por item (média dos SKUs com custo)
  const marginByItem = new Map<number, number[]>();
  for (const k of skus) if (k.margin !== null) marginByItem.set(k.item_id, [...(marginByItem.get(k.item_id) ?? []), k.margin]);
  const itemMargin = (id: number) => {
    const arr = marginByItem.get(id);
    return arr?.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
  };

  const perf = new Map<number, { expense: number; gmv: number; orders: number }>();
  for (const d of campDaily ?? []) {
    const id = Number(d.campaign_id);
    const cur = perf.get(id) ?? { expense: 0, gmv: 0, orders: 0 };
    cur.expense += Number(d.expense);
    cur.gmv += Number(d.broad_gmv);
    cur.orders += Number(d.broad_order);
    perf.set(id, cur);
  }

  const rows = (campaigns ?? [])
    .map((c) => {
      const p = perf.get(Number(c.campaign_id)) ?? { expense: 0, gmv: 0, orders: 0 };
      const margins = (c.item_ids ?? []).map((id: number) => itemMargin(Number(id))).filter((m: number | null): m is number => m !== null);
      const margin = margins.length ? margins.reduce((a: number, b: number) => a + b, 0) / margins.length : storeMargin;
      const roasMin = margin > 0 ? 1 / margin : null;
      const r = p.expense > 0 ? p.gmv / p.expense : null;
      const profit = p.gmv * margin - p.expense;
      const status = String(c.status ?? "").toLowerCase();
      const active = status === "ongoing";
      let tip: { text: string; tone: "good" | "bad" | "neutral" };
      if (!active && roasMin !== null && roasMin < 3) tip = { text: "Margem alta: reativar", tone: "good" };
      else if (!active) tip = { text: "—", tone: "neutral" };
      else if (r === null) tip = { text: "Sem dados ainda", tone: "neutral" };
      else if (roasMin === null) tip = { text: "Produto sem margem", tone: "bad" };
      else if (r >= roasMin * 1.3) tip = { text: "Aumentar orçamento", tone: "good" };
      else if (r >= roasMin) tip = { text: "Manter", tone: "neutral" };
      else if (r >= roasMin * 0.7) tip = { text: "Revisar palavras", tone: "bad" };
      else tip = { text: "Pausar ou subir preço", tone: "bad" };
      return { c, p, roas: r, roasMin, profit, tip, active, below: r !== null && roasMin !== null && r < roasMin };
    })
    .sort((a, b) => b.p.expense - a.p.expense);

  const belowCount = rows.filter((r) => r.below && r.active).length;

  const beSkus = skus
    .filter((k) => k.item_status === "NORMAL")
    .sort((a, b) => Number(b.inAds) - Number(a.inAds) || (b.roasMin ?? 0) - (a.roasMin ?? 0))
    .map((k) => ({
      key: `${k.item_id}:${k.model_id}`,
      label: k.name + (k.model_name ? ` (${k.model_name})` : "") + (k.inAds ? " · em Ads" : ""),
      price: k.price,
      margin: k.margin,
      roasMin: k.roasMin,
    }));

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[13px] text-ink-3">
            {period.title}
            {shop.last_sync_ads ? "" : " · Ads ainda não sincronizado"}
          </div>
          <h1 className="mt-1 font-display text-[30px] font-bold">Shopee Ads</h1>
        </div>
        <PeriodTabs base="/painel/ads" current={period.key} options={OPTIONS} />
      </div>

      {shop.ads_status === "no_permission" ? (
        <Notice>
          A Shopee não liberou os dados de anúncios para o app. Confirme que o app tem a permissão <b>Ads</b> no console da Shopee Open Platform e
          reautorize a loja em <Link href="/painel/conexao" className="font-semibold text-warn-text">Conexão Shopee</Link>.
        </Notice>
      ) : null}

      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Gasto em Ads" value={money(ads.expense)} tone="bad" sub={`${ads.clicks.toLocaleString("pt-BR")} cliques`} />
        <Kpi label="Vendas via Ads" value={money(ads.broad_gmv)} sub={`${ads.broad_order} pedidos`} />
        <Kpi
          label="ROAS"
          value={num2(roas)}
          sub={
            roas !== null && breakEven !== null ? (
              <span className={roas >= breakEven ? "text-ok" : "text-brand-dark"}>
                {roas >= breakEven ? "acima" : "abaixo"} do equilíbrio ({num1(breakEven)})
              </span>
            ) : (
              "—"
            )
          }
        />
        <Kpi label="ACOS" value={pct(safeDiv(ads.expense, ads.broad_gmv))} sub="gasto ÷ vendas Ads" />
        <Kpi label="TACOS" value={pct(safeDiv(ads.expense, s.revenue))} sub="gasto ÷ faturamento total" />
        <div className="rounded-[14px] bg-ink p-4 text-white">
          <div className="text-xs text-[#BDBDB6]">Lucro após Ads</div>
          <div className={`mt-1.5 font-display text-[21px] font-bold ${afterAds < 0 ? "text-brand-light" : "text-ok-neon"}`}>{moneySigned(afterAds)}</div>
          <div className="text-xs text-[#BDBDB6]">{pct(safeDiv(afterAds, s.revenue))} da receita</div>
        </div>
      </section>

      <section className="flex flex-wrap gap-4">
        <div className="min-w-0 flex-[2_1_520px] rounded-2xl border border-line bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Gasto × lucro após Ads, por dia</h2>
            <div className="flex gap-3.5 text-xs text-ink-3">
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-[3px] bg-[#F7B8A8]" />
                Gasto
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-[3px] w-3.5 bg-ok" />
                Lucro após Ads
              </span>
            </div>
          </div>
          <BarsLine bars={bars} line={line} labels={days.map(shortDate)} ariaLabel="Gasto em Ads e lucro após Ads por dia" />
        </div>
        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-3 rounded-2xl border border-line bg-white p-5">
          <h2 className="text-base font-semibold">ROAS de equilíbrio</h2>
          <p className="text-[13px] leading-relaxed text-ink-3">
            Abaixo deste ROAS, cada venda via Ads dá prejuízo. Calculado com custo, comissão, taxa e imposto de cada SKU.
          </p>
          <BreakEven skus={beSkus} />
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-white p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Campanhas</h2>
          <div className="flex gap-1.5">
            <Pill tone="dark">Todas ({rows.length})</Pill>
            {belowCount ? <Pill tone="bad">Abaixo do equilíbrio ({belowCount})</Pill> : null}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="tbl min-w-[900px]">
            <thead>
              <tr>
                <th className="w-[24%]">Campanha</th>
                <th>Tipo</th>
                <th className="text-right">Gasto</th>
                <th className="text-right">Vendas Ads</th>
                <th className="text-right">ROAS</th>
                <th className="text-right">ROAS mín.</th>
                <th className="text-right">Lucro após Ads</th>
                <th>Sugestão</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ c, p, roas: r, roasMin, profit, tip }) => (
                <tr key={c.campaign_id}>
                  <td>
                    <div className="font-semibold">{c.name}</div>
                    <div className="text-[11px] text-ink-3">
                      {STATUS_LABEL[String(c.status).toLowerCase()] ?? c.status ?? "—"}
                      {c.daily_budget ? ` · ${money(Number(c.daily_budget))}/dia` : ""}
                      {c.item_ids?.length ? ` · ${c.item_ids.length} produto${c.item_ids.length > 1 ? "s" : ""}` : ""}
                    </div>
                  </td>
                  <td>{TYPE_LABEL[String(c.placement ?? c.ad_type ?? "").toLowerCase()] ?? c.placement ?? c.ad_type ?? "—"}</td>
                  <td className="text-right">{money(p.expense)}</td>
                  <td className="text-right">{money(p.gmv)}</td>
                  <td className="text-right font-semibold">{num2(r)}</td>
                  <td className="text-right">{roasMin ? num1(roasMin) : "∞"}</td>
                  <td className={`text-right font-semibold ${p.expense === 0 ? "font-normal" : profit < 0 ? "text-brand-dark" : "text-ok"}`}>
                    {moneySigned(profit)}
                  </td>
                  <td>
                    <Pill tone={tip.tone}>{tip.text}</Pill>
                  </td>
                </tr>
              ))}
              {!rows.length ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-ink-3">
                    Nenhuma campanha sincronizada. Sincronize em Conexão Shopee.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-ink-3">
          Lucro após Ads = vendas atribuídas × margem antes de Ads dos produtos da campanha − gasto da campanha. Vendas atribuídas pela Shopee (modelo
          amplo, 7 dias após o clique).
        </p>
      </section>
    </>
  );
}
