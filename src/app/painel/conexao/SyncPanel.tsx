"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Step = "shop" | "products" | "orders" | "escrow" | "ads";
const LABEL: Record<Step, string> = {
  shop: "Dados da loja",
  products: "Produtos e fotos",
  orders: "Pedidos",
  escrow: "Repasses (comissão e taxas)",
  ads: "Shopee Ads",
};

export function SyncPanel({ shopId, autoFull }: { shopId: string; autoFull: boolean }) {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [log, setLog] = useState<{ step: Step; text: string; ok: boolean }[]>([]);
  const started = useRef(false);

  async function call(step: Step, full: boolean) {
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shopId, step, full }),
    });
    return res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
  }

  async function run(full: boolean) {
    setRunning(true);
    setLog([]);
    const push = (step: Step, text: string, ok = true) =>
      setLog((l) => [...l.filter((x) => x.step !== step), { step, text, ok }]);

    const steps: Step[] = full ? ["shop", "products", "orders", "escrow", "ads"] : ["orders", "escrow", "ads", "products"];
    for (const step of steps) {
      push(step, "sincronizando…");
      if (step === "escrow") {
        let total = 0;
        for (let i = 0; i < 40; i++) {
          const r = await call("escrow", full);
          if (!r.ok) {
            push(step, r.error ?? "erro", false);
            break;
          }
          total += r.escrow ?? 0;
          push(step, `${total} repasses${r.remaining ? ` · faltam ${r.remaining}` : ""}`);
          if (!r.remaining) break;
        }
        continue;
      }
      const r = await call(step, full);
      if (!r.ok) {
        push(step, r.error ?? "erro", false);
        continue;
      }
      const text =
        step === "products" ? `${r.products} SKUs` :
        step === "orders" ? `${r.orders} pedidos` :
        step === "ads" ? (r.adsError ? `sem permissão de Ads` : `${r.adsDays} dias · ${r.campaigns} campanhas`) :
        "ok";
      push(step, text, !r.adsError);
    }
    setRunning(false);
    router.refresh();
  }

  useEffect(() => {
    if (autoFull && !started.current) {
      started.current = true;
      run(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFull]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <button className="btn-dark" disabled={running} onClick={() => run(false)}>
          {running ? "Sincronizando…" : "Sincronizar agora"}
        </button>
        <button className="btn-light" disabled={running} onClick={() => run(true)} title="Reimporta tudo desde o início do mês anterior">
          Sincronização completa
        </button>
      </div>
      {log.length ? (
        <ul className="rounded-xl bg-paper p-3 text-xs leading-6">
          {log.map((l) => (
            <li key={l.step} className={l.ok ? "text-ink-2" : "text-brand-dark"}>
              <b>{LABEL[l.step]}:</b> {l.text}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
