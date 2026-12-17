"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

/** Só aparece no sandbox: cria produtos de teste via API. */
export function SeedButton({ shopId }: { shopId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<string[]>([]);

  async function run() {
    setBusy(true);
    setLog(["Criando produtos de teste… (pode levar até 1 min)"]);
    const res = await fetch("/api/dev/seed-products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shopId }),
    });
    const j = await res.json().catch(() => ({ log: [`HTTP ${res.status}`] }));
    setLog(j.log ?? [j.error ?? "erro"]);
    setBusy(false);
    router.refresh();
  }

  return (
    <section className="rounded-2xl border border-dashed border-line-strong bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Loja de teste (sandbox)</h2>
          <p className="text-[13px] text-ink-3">Cria 4 produtos com foto na loja de teste pela API. Só aparece no modo sandbox.</p>
        </div>
        <button className="btn-brand" disabled={busy} onClick={run}>
          {busy ? "Criando…" : "Criar produtos de teste"}
        </button>
      </div>
      {log.length ? (
        <ul className="mt-3 rounded-xl bg-paper p-3 font-mono text-xs leading-6 text-ink-2">
          {log.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
