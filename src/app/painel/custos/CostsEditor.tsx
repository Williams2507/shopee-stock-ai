"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ProductThumb } from "@/components/ProductThumb";
import { inputBR, money, num1, parseBR, pct } from "@/lib/format";
import { saveCosts } from "./actions";

export interface SkuView {
  key: string;
  item_id: number;
  model_id: number;
  name: string;
  model_name: string | null;
  sku: string | null;
  image_url: string | null;
  price: number;
  stock: number | null;
  active: boolean;
  cost: number | null;
  tax_rate: number | null;
  feeRate: number;
  inAds: boolean;
}

type Filter = "all" | "nocost" | "low" | "ads";

export function CostsEditor({
  shopId,
  initialTax,
  initialPackaging,
  initialFilter,
  skus,
}: {
  shopId: string;
  initialTax: number;
  initialPackaging: number;
  initialFilter: Filter;
  skus: SkuView[];
}) {
  const router = useRouter();
  const [tax, setTax] = useState(inputBR(initialTax * 100));
  const [packaging, setPackaging] = useState(inputBR(initialPackaging));
  const [costs, setCosts] = useState<Record<string, string>>(() =>
    Object.fromEntries(skus.map((s) => [s.key, inputBR(s.cost)])),
  );
  const [taxes, setTaxes] = useState<Record<string, string>>(() =>
    Object.fromEntries(skus.map((s) => [s.key, s.tax_rate === null ? "" : inputBR(s.tax_rate * 100, 1)])),
  );
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  const storeTax = (parseBR(tax) ?? 0) / 100;
  const pack = parseBR(packaging) ?? 0;

  const rows = useMemo(
    () =>
      skus.map((s) => {
        const cost = parseBR(costs[s.key] ?? "");
        const own = parseBR(taxes[s.key] ?? "");
        const effTax = own === null ? storeTax : own / 100;
        const margin = cost === null || s.price <= 0 ? null : 1 - s.feeRate - effTax - (cost + pack) / s.price;
        return { s, cost, effTax, margin, roasMin: margin !== null && margin > 0 ? 1 / margin : null };
      }),
    [skus, costs, taxes, storeTax, pack],
  );

  const counts = {
    all: rows.length,
    nocost: rows.filter((r) => r.cost === null).length,
    low: rows.filter((r) => r.margin !== null && r.margin < 0.1).length,
    ads: rows.filter((r) => r.s.inAds).length,
  };

  const visible = rows.filter((r) => {
    if (filter === "nocost" && r.cost !== null) return false;
    if (filter === "low" && !(r.margin !== null && r.margin < 0.1)) return false;
    if (filter === "ads" && !r.s.inAds) return false;
    const t = q.trim().toLowerCase();
    if (t && ![r.s.name, r.s.model_name, r.s.sku, String(r.s.item_id)].some((v) => v && v.toLowerCase().includes(t))) return false;
    return true;
  });

  const dirty =
    skus.some((s) => parseBR(costs[s.key] ?? "") !== s.cost || (parseBR(taxes[s.key] ?? "") ?? null) !== (s.tax_rate === null ? null : Math.round(s.tax_rate * 1000) / 10)) ||
    Math.abs(storeTax - initialTax) > 1e-9 ||
    Math.abs(pack - initialPackaging) > 1e-9;

  function onSave() {
    setMsg(null);
    const items = skus
      .map((s) => {
        const cost = parseBR(costs[s.key] ?? "");
        const own = parseBR(taxes[s.key] ?? "");
        return { item_id: s.item_id, model_id: s.model_id, cost, tax_rate: own === null ? null : own / 100, _s: s };
      })
      .filter((i) => i.cost !== i._s.cost || (i.tax_rate ?? null) !== i._s.tax_rate)
      .map(({ _s, ...rest }) => rest);

    start(async () => {
      const r = await saveCosts({ shopId, taxRate: storeTax, packaging: pack, items });
      if (r.ok) {
        setMsg({ ok: true, text: `Salvo. ${r.saved ?? 0} SKU(s) atualizados.` });
        router.refresh();
      } else setMsg({ ok: false, text: r.error ?? "Erro ao salvar" });
    });
  }

  /** CSV/TSV com colunas: sku (ou item_id) ; custo [; imposto %] */
  async function onImport(file: File) {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (!lines.length) return;
    const sep = lines[0].includes(";") ? ";" : lines[0].includes("\t") ? "\t" : ",";
    const bySku = new Map<string, SkuView[]>();
    for (const s of skus) {
      for (const k of [s.sku, String(s.item_id), `${s.item_id}:${s.model_id}`]) {
        if (!k) continue;
        const key = k.trim().toLowerCase();
        bySku.set(key, [...(bySku.get(key) ?? []), s]);
      }
    }
    let matched = 0;
    const nextCosts = { ...costs };
    const nextTaxes = { ...taxes };
    for (const line of lines) {
      const cols = line.split(sep).map((c) => c.replace(/^"|"$/g, "").trim());
      const targets = bySku.get((cols[0] ?? "").toLowerCase());
      const cost = parseBR(cols[1] ?? "");
      if (!targets || cost === null) continue;
      for (const t of targets) {
        nextCosts[t.key] = inputBR(cost);
        const tx = parseBR(cols[2] ?? "");
        if (tx !== null) nextTaxes[t.key] = inputBR(tx, 1);
        matched++;
      }
    }
    setCosts(nextCosts);
    setTaxes(nextTaxes);
    setMsg({
      ok: matched > 0,
      text: matched ? `${matched} SKU(s) preenchidos pela planilha. Confira e clique em Salvar.` : "Nenhum SKU da planilha bateu com os da loja. Use colunas: SKU;custo;imposto%",
    });
  }

  function downloadTemplate() {
    const lines = ["sku;custo;imposto_percentual_opcional", ...skus.map((s) => `${s.sku || `${s.item_id}:${s.model_id}`};${inputBR(s.cost)};`)];
    const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "custos-margempro.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const chip = (key: Filter, label: string, warn = false) => (
    <button
      type="button"
      onClick={() => setFilter(key)}
      className={`chip ${filter === key ? "chip-on" : warn && counts[key] ? "bg-brand-soft text-brand-deep" : ""}`}
    >
      {label} ({counts[key]})
    </button>
  );

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[13px] text-ink-3">
            {skus.length} SKUs importados da Shopee · {counts.nocost} sem custo
          </div>
          <h1 className="mt-1 font-display text-[30px] font-bold">Custos por SKU</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-light" onClick={downloadTemplate}>
            Baixar modelo
          </button>
          <button type="button" className="btn-light" onClick={() => fileRef.current?.click()}>
            Importar planilha
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.txt,.tsv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImport(f);
              e.target.value = "";
            }}
          />
          <button type="button" className="btn-dark" disabled={!dirty || pending} onClick={onSave}>
            {pending ? "Salvando…" : "Salvar alterações"}
          </button>
        </div>
      </div>

      {msg ? (
        <div className={`rounded-xl px-4 py-3 text-[13px] ${msg.ok ? "bg-ok-bg text-ok-dark" : "bg-brand-soft text-brand-deep"}`}>{msg.text}</div>
      ) : null}

      <section className="flex flex-wrap gap-3">
        <div className="flex flex-[1_1_260px] flex-col gap-2 rounded-[14px] border border-line bg-white p-4">
          <label htmlFor="imp" className="text-xs text-ink-3">Imposto padrão da loja (sobre a venda)</label>
          <div className="flex items-center gap-2">
            <input id="imp" value={tax} onChange={(e) => setTax(e.target.value)} inputMode="decimal" className="input w-[90px] text-right text-sm font-semibold" />
            <span className="text-sm">%</span>
            <span className="text-xs text-ink-3">ex.: Simples Nacional · vale para todo SKU sem alíquota própria</span>
          </div>
        </div>
        <div className="flex flex-[1_1_260px] flex-col gap-2 rounded-[14px] border border-line bg-white p-4">
          <label htmlFor="emb" className="text-xs text-ink-3">Embalagem por pedido</label>
          <div className="flex items-center gap-2">
            <span className="text-sm">R$</span>
            <input id="emb" value={packaging} onChange={(e) => setPackaging(e.target.value)} inputMode="decimal" className="input w-[90px] text-right text-sm font-semibold" />
            <span className="text-xs text-ink-3">somado ao custo de cada pedido</span>
          </div>
        </div>
        <div className="flex-[1_1_260px] rounded-[14px] border border-warn-border bg-warn-bg p-4 text-[13px] leading-relaxed text-warn-text">
          <b>Comissão e taxa da Shopee vêm da API</b>, pedido a pedido (repasse). Aqui você cadastra só o que a Shopee não sabe: custo, imposto e embalagem.
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-white p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {chip("all", "Todos")}
            {chip("nocost", "Sem custo", true)}
            {chip("low", "Margem abaixo de 10%")}
            {chip("ads", "Em campanha de Ads")}
          </div>
          <div>
            <label className="sr-only" htmlFor="b2">Buscar SKU</label>
            <input id="b2" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar SKU ou nome" className="input w-[240px] max-w-full" />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="tbl min-w-[880px]">
            <thead>
              <tr>
                <th className="w-[34%]">Produto</th>
                <th className="text-right">Preço</th>
                <th className="text-right">Custo (R$)</th>
                <th className="text-right">Imposto (%)</th>
                <th className="text-right">Comissão+taxa</th>
                <th className="text-right">Margem</th>
                <th className="text-right">ROAS mín.</th>
              </tr>
            </thead>
            <tbody>
              {visible.map(({ s, cost, margin, roasMin, effTax }) => (
                <tr key={s.key} className={s.active ? "" : "opacity-60"}>
                  <td>
                    <div className="flex items-center gap-3">
                      <ProductThumb src={s.image_url} alt={s.name} />
                      <div className="min-w-0">
                        <div className="truncate" title={s.name}>
                          {s.name}
                          {s.model_name ? <span className="text-ink-3"> · {s.model_name}</span> : null}
                        </div>
                        <div className="text-[11px] text-ink-3">
                          {s.sku ? `SKU ${s.sku}` : `ID ${s.item_id}`}
                          {s.inAds ? " · em Ads" : ""}
                          {!s.active ? " · inativo" : ""}
                          {s.stock !== null ? ` · estoque ${s.stock}` : ""}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="text-right">{money(s.price)}</td>
                  <td className="text-right">
                    <input
                      aria-label={`Custo ${s.name}`}
                      value={costs[s.key] ?? ""}
                      placeholder="0,00"
                      inputMode="decimal"
                      onChange={(e) => setCosts({ ...costs, [s.key]: e.target.value })}
                      className={`w-[78px] rounded-lg border px-2 py-1.5 text-right text-[13px] outline-none focus:border-ink-4 ${
                        cost === null ? "border-[#F0A08C] bg-[#FFF7F5]" : "border-line"
                      }`}
                    />
                  </td>
                  <td className="text-right">
                    <input
                      aria-label={`Imposto próprio ${s.name}`}
                      value={taxes[s.key] ?? ""}
                      placeholder={num1(storeTax * 100)}
                      inputMode="decimal"
                      onChange={(e) => setTaxes({ ...taxes, [s.key]: e.target.value })}
                      title={`Vazio = padrão da loja (${pct(effTax)})`}
                      className="w-[60px] rounded-lg border border-line px-2 py-1.5 text-right text-[13px] outline-none placeholder:text-ink-4 focus:border-ink-4"
                    />
                  </td>
                  <td className="text-right">{pct(s.feeRate)}</td>
                  <td
                    className={`text-right font-semibold ${
                      margin === null ? "font-normal text-brand-deep" : margin < 0.05 ? "text-brand-dark" : margin < 0.1 ? "text-warn" : ""
                    }`}
                  >
                    {margin === null ? "sem custo" : pct(margin)}
                  </td>
                  <td className="text-right">{roasMin ? num1(roasMin) : margin !== null ? "∞" : "—"}</td>
                </tr>
              ))}
              {!visible.length ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-ink-3">
                    {skus.length ? "Nenhum SKU neste filtro." : "Nenhum produto ainda. Rode a sincronização em Conexão Shopee."}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-ink-3">
          Mudou o custo? O novo valor vale a partir de hoje; pedidos antigos mantêm o custo da época. O primeiro custo cadastrado de um SKU vale para todo o histórico.
          Comissão+taxa = média real dos repasses desse SKU nos últimos 60 dias (ou da loja, se ainda não vendeu).
        </p>
      </section>
    </>
  );
}
