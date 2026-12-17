"use client";
import { useMemo, useState } from "react";
import { ProductThumb } from "@/components/ProductThumb";

export interface OrderView {
  sn: string;
  time: string;
  title: string;
  sub: string;
  image: string | null;
  sale: string;
  fees: string;
  cost: string;
  profit: string;
  profitNeg: boolean;
  margin: string;
  marginLow: boolean;
  badge: string | null;
  search: string;
}

export function OrdersTable({ rows, exportHref }: { rows: OrderView[]; exportHref: string }) {
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(50);
  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? rows.filter((r) => r.search.includes(t)) : rows;
  }, [q, rows]);

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold">Pedidos do período ({rows.length})</h2>
        <div className="no-print flex gap-2">
          <label className="sr-only" htmlFor="busca">Buscar pedido</label>
          <input
            id="busca"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por produto, SKU ou nº do pedido"
            className="input w-[280px] max-w-full"
          />
          <a href={exportHref} className="btn-light">Exportar CSV</a>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="tbl min-w-[860px]">
          <thead>
            <tr>
              <th className="w-[34%]">Produto</th>
              <th>Hora</th>
              <th className="text-right">Venda</th>
              <th className="text-right">Comissão+taxa</th>
              <th className="text-right">Custo</th>
              <th className="text-right">Lucro</th>
              <th className="text-right">Margem</th>
            </tr>
          </thead>
          <tbody>
            {filtered.slice(0, limit).map((r) => (
              <tr key={r.sn}>
                <td>
                  <div className="flex items-center gap-3">
                    <ProductThumb src={r.image} alt={r.title} />
                    <div className="min-w-0">
                      <div className="truncate">{r.title}</div>
                      <div className="text-[11px] text-ink-3">
                        {r.sub}
                        {r.badge ? <span className="ml-1.5 rounded bg-paper px-1.5 py-0.5 text-[10px] font-semibold text-ink-2">{r.badge}</span> : null}
                      </div>
                    </div>
                  </div>
                </td>
                <td>{r.time}</td>
                <td className="text-right">{r.sale}</td>
                <td className="text-right">{r.fees}</td>
                <td className="text-right">{r.cost}</td>
                <td className={`text-right font-semibold ${r.profitNeg ? "text-brand-dark" : "text-ok"}`}>{r.profit}</td>
                <td className={`text-right ${r.marginLow ? "text-warn" : ""}`}>{r.margin}</td>
              </tr>
            ))}
            {!filtered.length ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-ink-3">Nenhum pedido no período.</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      {filtered.length > limit ? (
        <button className="btn-light mt-3" onClick={() => setLimit(limit + 100)}>
          Mostrar mais ({filtered.length - limit})
        </button>
      ) : null}
    </>
  );
}
