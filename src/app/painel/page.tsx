import Link from "next/link";
import { getContext } from "@/lib/shop";
import { NoShop } from "@/components/NoShop";
import { PeriodTabs } from "@/components/PeriodTabs";
import { LineCompare } from "@/components/Charts";
import { ProductThumb } from "@/components/ProductThumb";
import { OrdersTable, type OrderView } from "./OrdersTable";
import { PERIODS, daysBetween, getPeriod, hourOf, shortDate, ymdOf } from "@/lib/dates";
import { adsTotals, calcOrder, fetchOrders, profitSeries, storeFeeRate, summarize, topProducts } from "@/lib/metrics";
import { hhmm, minus, money, moneySigned, num1, pct, safeDiv } from "@/lib/format";

export const metadata = { title: "Visão geral" };

const STATUS_LABEL: Record<string, string> = {
  CANCELLED: "cancelado",
  IN_CANCEL: "cancelando",
  TO_RETURN: "devolução",
  READY_TO_SHIP: "a enviar",
  PROCESSED: "processado",
  SHIPPED: "enviado",
  TO_CONFIRM_RECEIVE: "entregue",
  COMPLETED: "concluído",
};

export default async function Overview({ searchParams }: { searchParams: { p?: string } }) {
  const { supabase, shop } = await getContext();
  if (!shop) return <NoShop title="Visão geral" />;

  const period = getPeriod(searchParams.p);
  const prevDays = daysBetween(ymdOf(period.prevFrom), ymdOf(new Date(period.prevTo.getTime() - 1)));
  const days = daysBetween(period.fromYmd, period.toYmd);

  const [feeRate, orders, prevOrders, ads, prevAds, { count: noCost }] = await Promise.all([
    storeFeeRate(supabase, shop.id),
    fetchOrders(supabase, shop.id, period.from, period.to),
    fetchOrders(supabase, shop.id, period.prevFrom, period.prevTo),
    adsTotals(supabase, shop.id, period.fromYmd, period.toYmd),
    adsTotals(supabase, shop.id, prevDays[0], prevDays[prevDays.length - 1]),
    supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("shop_id", shop.id)
      .is("cost", null)
      .eq("item_status", "NORMAL"),
  ]);

  const calcs = orders.map((o) => calcOrder(o, shop, feeRate));
  const prevCalcs = prevOrders.map((o) => calcOrder(o, shop, feeRate));
  const s = summarize(calcs);
  const ps = summarize(prevCalcs);

  const net = s.profit - ads.expense;
  const prevNet = ps.profit - prevAds.expense;
  const storeRoas = ads.expense > 0 ? ads.broad_gmv / ads.expense : null;
  const breakEven = s.profit > 0 ? s.revenue / s.profit : null;

  // gráfico
  let current: number[], previous: number[], labels: string[];
  if (period.hourly) {
    current = profitSeries(calcs, true, []);
    previous = profitSeries(prevCalcs, true, []);
    const nowH = hourOf(new Date());
    if (period.key === "hoje") current = current.slice(0, nowH + 1);
    labels = Array.from({ length: 24 }, (_, h) => `${h}h`);
  } else {
    current = profitSeries(calcs, false, days).map((v, i) => v - (ads.byDay.get(days[i]) ?? 0));
    previous = profitSeries(prevCalcs, false, prevDays).map((v, i) => v - (prevAds.byDay.get(prevDays[i]) ?? 0));
    while (previous.length < current.length) previous.push(0);
    previous = previous.slice(0, current.length);
    labels = days.map(shortDate);
  }

  const top = topProducts(calcs);

  const rows: OrderView[] = calcs.map((c) => {
    const first = c.order.order_items?.[0];
    const more = (c.order.order_items?.length ?? 0) - 1;
    const title = (first?.name ?? "Pedido") + (more > 0 ? ` + ${more} ${more === 1 ? "item" : "itens"}` : "");
    const margin = c.gross ? c.profit / c.gross : 0;
    const badge =
      c.kind !== "active"
        ? STATUS_LABEL[c.order.status] ?? c.order.status
        : c.missingCost
          ? "sem custo"
          : c.estimated
            ? "taxa estimada"
            : null;
    const date = period.hourly ? hhmm(c.order.created_at) : `${shortDate(ymdOf(new Date(c.order.created_at)))} ${hhmm(c.order.created_at)}`;
    return {
      sn: c.order.order_sn,
      time: date,
      title,
      sub: `${first?.sku ? `SKU ${first.sku} · ` : ""}#${c.order.order_sn}`,
      image: first?.image_url ?? null,
      sale: money(c.gross),
      fees: c.kind === "active" ? minus(c.fees) : "—",
      cost: c.kind === "active" ? minus(c.cost + c.packaging) : "—",
      profit: c.kind === "active" ? moneySigned(c.profit) : "—",
      profitNeg: c.profit < 0,
      margin: c.kind === "active" ? pct(margin) : "—",
      marginLow: c.kind === "active" && margin < 0.1,
      badge,
      search: [c.order.order_sn, ...(c.order.order_items ?? []).flatMap((i) => [i.name, i.sku, i.model_name])]
        .filter(Boolean)
        .join(" ")
        .toLowerCase(),
    };
  });

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[13px] text-ink-3">{period.title}</div>
          <h1 className="mt-1 font-display text-[30px] font-bold">Visão geral</h1>
        </div>
        <PeriodTabs base="/painel" current={period.key} options={PERIODS} />
      </div>

      <section className="grid grid-cols-2 gap-6 rounded-[18px] bg-ink px-7 py-6 text-white lg:grid-cols-4">
        <div>
          <div className="text-[13px] text-[#BDBDB6]">Lucro líquido (após Ads)</div>
          <div className={`mt-1 font-display text-[34px] font-bold xl:text-[38px] ${net < 0 ? "text-brand-light" : "text-ok-neon"}`}>
            {moneySigned(net)}
          </div>
          <div className="text-xs text-[#BDBDB6]">
            {pct(safeDiv(net, s.revenue))} do faturamento · {period.prevLabel} {moneySigned(prevNet)}
          </div>
        </div>
        <div>
          <div className="text-[13px] text-[#BDBDB6]">Faturamento</div>
          <div className="mt-1 font-display text-[34px] font-bold xl:text-[38px]">{money(s.revenue)}</div>
          <div className="text-xs text-[#BDBDB6]">
            {s.orders} pedidos · ticket {money(safeDiv(s.revenue, s.orders))}
          </div>
        </div>
        <div>
          <div className="text-[13px] text-[#BDBDB6]">Gasto em Ads</div>
          <div className="mt-1 font-display text-[34px] font-bold text-brand-light xl:text-[38px]">{money(ads.expense)}</div>
          <div className="text-xs text-[#BDBDB6]">TACOS {pct(safeDiv(ads.expense, s.revenue))} do faturamento</div>
        </div>
        <div>
          <div className="text-[13px] text-[#BDBDB6]">ROAS da loja</div>
          <div className="mt-1 font-display text-[34px] font-bold xl:text-[38px]">{storeRoas ? num1(storeRoas) : "—"}</div>
          <div className="text-xs text-[#BDBDB6]">equilíbrio: ROAS {breakEven ? num1(breakEven) : "—"}</div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <SmallCard label="Custo dos produtos" value={money(s.cost + s.packaging)} sub={pct(safeDiv(s.cost + s.packaging, s.revenue))} />
        <SmallCard label="Comissão + taxa Shopee" value={money(s.fees)} sub={pct(safeDiv(s.fees, s.revenue))} />
        <SmallCard label="Frete pago + ajustes" value={money(s.shipping - s.adjustments)} sub={pct(safeDiv(s.shipping - s.adjustments, s.revenue))} />
        <SmallCard
          label="Impostos"
          value={money(s.tax)}
          sub={
            shop.tax_rate > 0 ? (
              `${pct(shop.tax_rate)} padrão`
            ) : (
              <Link href="/painel/custos" className="text-brand-dark">Definir alíquota</Link>
            )
          }
        />
        <SmallCard label="Cancel. / devoluções" value={`${s.cancelCount} / ${s.returnCount}`} sub={money(s.cancelGross + s.returnGross)} />
      </section>

      <section className="flex flex-wrap gap-4">
        <div className="min-w-0 flex-[2_1_520px] rounded-2xl border border-line bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">{period.hourly ? "Lucro por hora (antes de Ads)" : "Lucro por dia (após Ads)"}</h2>
            <div className="flex gap-3.5 text-xs text-ink-3">
              <span className="flex items-center gap-1.5">
                <span className="h-[3px] w-3.5 bg-brand" />
                Período
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3.5 border-t-2 border-dashed border-ink-4" />
                {period.prevLabel}
              </span>
            </div>
          </div>
          <LineCompare current={current} previous={previous} labels={labels} ariaLabel="Lucro do período comparado com o período anterior" />
        </div>

        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-3 rounded-2xl border border-line bg-white p-5">
          <h2 className="text-base font-semibold">Mais lucrativos</h2>
          {top.length ? (
            top.map((t) => (
              <div key={t.name} className="flex items-center gap-3 text-[13px]">
                <ProductThumb src={t.image} alt={t.name} size={34} />
                <span className="min-w-0 flex-1 truncate" title={t.name}>
                  {t.name}
                  <span className="block text-[11px] text-ink-3">{t.qty} un.</span>
                </span>
                <b className={t.profit < 0 ? "text-brand-dark" : "text-ok"}>{moneySigned(t.profit)}</b>
              </div>
            ))
          ) : (
            <p className="text-[13px] text-ink-3">Sem vendas no período.</p>
          )}
          {noCost ? (
            <div className="mt-auto rounded-[10px] bg-warn-bg p-3 text-xs leading-relaxed text-warn-text">
              {noCost} SKU{noCost > 1 ? "s" : ""} sem custo cadastrado — o lucro deles aparece maior do que é.{" "}
              <Link href="/painel/custos?f=sem-custo" className="font-semibold text-warn-text">
                Cadastrar
              </Link>
            </div>
          ) : null}
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-white p-5">
        <OrdersTable rows={rows} exportHref={`/api/export?p=${period.key}`} />
        {calcs.some((c) => c.estimated && c.kind === "active") ? (
          <p className="mt-3 text-xs text-ink-3">
            “Taxa estimada”: a Shopee ainda não liberou o repasse; usamos a taxa média real da loja ({pct(feeRate)}) até atualizar.
          </p>
        ) : null}
      </section>
    </>
  );
}

function SmallCard({ label, value, sub }: { label: string; value: string; sub: React.ReactNode }) {
  return (
    <div className="rounded-[14px] border border-line bg-white p-4">
      <div className="text-xs text-ink-3">{label}</div>
      <div className="mt-1.5 text-xl font-bold">{value}</div>
      <div className="text-xs text-ink-3">{sub}</div>
    </div>
  );
}
