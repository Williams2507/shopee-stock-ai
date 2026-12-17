"use client";
import { useState } from "react";
import { money, num1, pct } from "@/lib/format";

export interface BreakEvenSku {
  key: string;
  label: string;
  price: number;
  margin: number | null;
  roasMin: number | null;
}

export function BreakEven({ skus }: { skus: BreakEvenSku[] }) {
  const [key, setKey] = useState(skus[0]?.key ?? "");
  const s = skus.find((x) => x.key === key);
  if (!skus.length) return <p className="text-[13px] text-ink-3">Cadastre o custo dos produtos para ver o ROAS mínimo de cada um.</p>;

  let advice: { tone: "warn" | "ok" | "bad"; text: string };
  if (!s || s.margin === null) advice = { tone: "warn", text: "Sem custo cadastrado para este produto." };
  else if (s.margin <= 0) advice = { tone: "bad", text: "Este produto dá prejuízo mesmo sem anúncio. Revise preço ou custo antes de anunciar." };
  else if (s.roasMin! > 8) advice = { tone: "warn", text: "Este produto quase não tem margem para anunciar. Suba o preço ou tire das campanhas." };
  else if (s.roasMin! > 4) advice = { tone: "warn", text: "Margem apertada: só anuncie com ROAS bem acima do mínimo." };
  else advice = { tone: "ok", text: "Boa margem para anunciar. Campanhas acima deste ROAS dão lucro." };

  const toneCls =
    advice.tone === "bad" ? "bg-brand-soft text-brand-deep" : advice.tone === "ok" ? "bg-ok-bg text-ok-dark" : "bg-warn-bg text-warn-text";

  return (
    <>
      <label htmlFor="sku" className="text-xs text-ink-3">Produto</label>
      <select id="sku" value={key} onChange={(e) => setKey(e.target.value)} className="input">
        {skus.map((x) => (
          <option key={x.key} value={x.key}>
            {x.label} — {money(x.price)}
          </option>
        ))}
      </select>
      <div className="grid grid-cols-2 gap-2 text-[13px]">
        <div className="rounded-[10px] bg-paper p-2.5">
          Margem antes de Ads
          <div className="text-base font-bold">{s?.margin === null || !s ? "—" : pct(s.margin)}</div>
        </div>
        <div className="rounded-[10px] bg-brand-soft p-2.5 text-brand-deep">
          ROAS mínimo
          <div className="text-base font-bold">{s?.roasMin ? num1(s.roasMin) : s?.margin !== null && s ? "∞" : "—"}</div>
        </div>
      </div>
      <div className={`rounded-[10px] p-3 text-xs leading-relaxed ${toneCls}`}>{advice.text}</div>
    </>
  );
}
