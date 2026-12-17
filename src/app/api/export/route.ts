import { NextResponse } from "next/server";
import { getContext } from "@/lib/shop";
import { getPeriod, ymdOf } from "@/lib/dates";
import { calcOrder, fetchOrders, storeFeeRate } from "@/lib/metrics";
import { hhmm } from "@/lib/format";

export const dynamic = "force-dynamic";

const n2 = (v: number) => v.toFixed(2).replace(".", ",");
const esc = (s: unknown) => {
  const t = String(s ?? "");
  return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

/** CSV dos pedidos do período (separador ; para abrir direto no Excel BR). */
export async function GET(request: Request) {
  const { supabase, shop } = await getContext();
  if (!shop) return NextResponse.json({ error: "sem loja" }, { status: 400 });
  const period = getPeriod(new URL(request.url).searchParams.get("p") ?? undefined);
  const [feeRate, orders] = await Promise.all([
    storeFeeRate(supabase, shop.id),
    fetchOrders(supabase, shop.id, period.from, period.to),
  ]);

  const header = ["Pedido", "Data", "Hora", "Status", "Produtos", "SKUs", "Venda", "Comissao_taxas", "Frete", "Ajustes", "Custo", "Embalagem", "Imposto", "Lucro_antes_Ads", "Repasse_confirmado"];
  const lines = [header.join(";")];
  for (const o of orders) {
    const c = calcOrder(o, shop, feeRate);
    lines.push(
      [
        o.order_sn,
        ymdOf(new Date(o.created_at)),
        hhmm(o.created_at),
        o.status,
        (o.order_items ?? []).map((i) => `${i.quantity}x ${i.name}${i.model_name ? ` (${i.model_name})` : ""}`).join(" | "),
        (o.order_items ?? []).map((i) => i.sku ?? "").join(" | "),
        n2(c.gross),
        n2(c.fees),
        n2(c.shipping),
        n2(c.adjustments),
        n2(c.cost),
        n2(c.packaging),
        n2(c.tax),
        n2(c.profit),
        c.estimated ? "nao" : "sim",
      ]
        .map(esc)
        .join(";"),
    );
  }
  return new NextResponse("﻿" + lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="pedidos-${period.fromYmd}-a-${period.toYmd}.csv"`,
    },
  });
}
