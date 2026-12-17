import { money } from "@/lib/format";

function niceMax(v: number) {
  if (v <= 0) return 10;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 1.5, 2, 3, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

/** Duas linhas: atual (sólida) e comparação (tracejada). */
export function LineCompare({
  current,
  previous,
  labels,
  ariaLabel,
}: {
  current: number[];
  previous: number[];
  labels: string[];
  ariaLabel: string;
}) {
  const W = 600, H = 200, L = 46, T = 14, B = 170;
  const all = [...current, ...previous];
  const minV = Math.min(0, ...all);
  const maxV = niceMax(Math.max(...all, 1));
  const span = maxV - minV || 1;
  const x = (i: number) => L + (i * (W - L - 6)) / Math.max(1, Math.max(labels.length, current.length) - 1);
  const y = (v: number) => B - ((v - minV) / span) * (B - T);
  const pts = (arr: number[]) => arr.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const ticks = [minV, minV + span / 3, minV + (2 * span) / 3, maxV];
  const step = Math.ceil(labels.length / 6);

  return (
    <svg viewBox={`0 0 ${W} ${H + 22}`} className="mt-3 h-[230px] w-full" role="img" aria-label={ariaLabel}>
      <g stroke="#EFEFEA">
        {ticks.map((t) => (
          <line key={t} x1={L} x2={W} y1={y(t)} y2={y(t)} />
        ))}
      </g>
      {minV < 0 ? <line x1={L} x2={W} y1={y(0)} y2={y(0)} stroke="#C9C9C2" /> : null}
      <g fontSize="10" fill="#8E8E87" fontFamily="Inter, sans-serif">
        {ticks.map((t) => (
          <text key={t} x={0} y={y(t) + 4}>
            {money(Math.round(t)).replace(",00", "")}
          </text>
        ))}
        {labels.map((l, i) =>
          i % step === 0 || i === labels.length - 1 ? (
            <text key={i} x={x(i)} y={H + 12} textAnchor="middle">
              {l}
            </text>
          ) : null,
        )}
      </g>
      <polyline fill="none" stroke="#8E8E87" strokeWidth="2" strokeDasharray="5 4" points={pts(previous)} />
      <polyline fill="none" stroke="#EE4D2D" strokeWidth="3" strokeLinejoin="round" points={pts(current)} />
    </svg>
  );
}

/** Barras (gasto) + linha (lucro após Ads). */
export function BarsLine({ bars, line, labels, ariaLabel }: { bars: number[]; line: number[]; labels: string[]; ariaLabel: string }) {
  const W = 600, H = 200, L = 52, T = 14, B = 170;
  const minV = Math.min(0, ...line);
  const maxV = niceMax(Math.max(...bars, ...line, 1));
  const span = maxV - minV || 1;
  const n = Math.max(1, bars.length);
  const slot = (W - L - 6) / n;
  const cx = (i: number) => L + slot * i + slot / 2;
  const y = (v: number) => B - ((v - minV) / span) * (B - T);
  const bw = Math.max(3, Math.min(26, slot * 0.6));
  const step = Math.ceil(labels.length / 8);
  const ticks = [minV, minV + span / 2, maxV];

  return (
    <svg viewBox={`0 0 ${W} ${H + 22}`} className="mt-3 h-[230px] w-full" role="img" aria-label={ariaLabel}>
      <g stroke="#EFEFEA">
        {ticks.map((t) => (
          <line key={t} x1={L} x2={W} y1={y(t)} y2={y(t)} />
        ))}
      </g>
      {minV < 0 ? <line x1={L} x2={W} y1={y(0)} y2={y(0)} stroke="#C9C9C2" /> : null}
      <g fontSize="10" fill="#8E8E87" fontFamily="Inter, sans-serif">
        {ticks.map((t) => (
          <text key={t} x={0} y={y(t) + 4}>
            {money(Math.round(t)).replace(",00", "")}
          </text>
        ))}
        {labels.map((l, i) =>
          i % step === 0 || i === labels.length - 1 ? (
            <text key={i} x={cx(i)} y={H + 12} textAnchor="middle">
              {l}
            </text>
          ) : null,
        )}
      </g>
      <g fill="#F7B8A8">
        {bars.map((v, i) => (
          <rect key={i} x={cx(i) - bw / 2} y={y(Math.max(0, v))} width={bw} height={Math.max(0, y(0) - y(v))} rx="2" />
        ))}
      </g>
      <polyline
        fill="none"
        stroke="#0E7A45"
        strokeWidth="3"
        strokeLinejoin="round"
        points={line.map((v, i) => `${cx(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}
      />
    </svg>
  );
}
