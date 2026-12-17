import type { ReactNode } from "react";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-white p-5 ${className}`}>{children}</section>;
}

export function PageHeader({ kicker, title, actions }: { kicker: ReactNode; title: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="text-[13px] text-ink-3">{kicker}</div>
        <h1 className="mt-1 font-display text-[30px] font-bold leading-tight">{title}</h1>
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function Kpi({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "bad" | "good" }) {
  return (
    <div className="rounded-[14px] border border-line bg-white p-4">
      <div className="text-xs text-ink-3">{label}</div>
      <div className={`mt-1.5 font-display text-[21px] font-bold ${tone === "bad" ? "text-brand-dark" : tone === "good" ? "text-ok" : ""}`}>
        {value}
      </div>
      {sub ? <div className="text-xs text-ink-3">{sub}</div> : null}
    </div>
  );
}

export function Notice({ children, tone = "warn" }: { children: ReactNode; tone?: "warn" | "bad" | "ok" }) {
  const cls =
    tone === "bad"
      ? "bg-brand-soft text-brand-deep border-[#F0A08C]"
      : tone === "ok"
        ? "bg-ok-bg text-ok-dark border-[#BFE6CF]"
        : "bg-warn-bg text-warn-text border-warn-border";
  return <div className={`rounded-xl border px-4 py-3 text-[13px] leading-relaxed ${cls}`}>{children}</div>;
}

export function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "good" | "bad" | "dark" }) {
  const cls =
    tone === "good" ? "bg-ok-bg text-ok-dark" : tone === "bad" ? "bg-brand-soft text-brand-deep" : tone === "dark" ? "bg-ink text-white" : "bg-paper text-ink-2";
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-1 text-xs ${cls}`}>{children}</span>;
}
