import Link from "next/link";

export function PeriodTabs({ base, current, options }: { base: string; current: string; options: { key: string; label: string }[] }) {
  return (
    <div className="no-print flex flex-wrap gap-1.5 rounded-xl border border-line bg-white p-1">
      {options.map((o) => (
        <Link
          key={o.key}
          href={`${base}?p=${o.key}`}
          className={`rounded-lg px-3.5 py-2 text-[13px] no-underline ${
            o.key === current ? "bg-ink font-semibold text-white" : "font-medium text-ink-2 hover:bg-paper"
          }`}
        >
          {o.label}
        </Link>
      ))}
    </div>
  );
}
