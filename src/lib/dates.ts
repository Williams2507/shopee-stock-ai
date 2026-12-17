// Datas no fuso de Brasília (UTC-3, sem horário de verão desde 2019).
const OFFSET_MS = -3 * 60 * 60 * 1000;

export type Ymd = string; // "2026-12-14"

export function ymdOf(d: Date): Ymd {
  return new Date(d.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}
export function hourOf(d: Date): number {
  return new Date(d.getTime() + OFFSET_MS).getUTCHours();
}
export function brToday(): Ymd {
  return ymdOf(new Date());
}
export function startOf(ymd: Ymd): Date {
  return new Date(`${ymd}T00:00:00-03:00`);
}
export function addDays(ymd: Ymd, n: number): Ymd {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function daysBetween(from: Ymd, to: Ymd): Ymd[] {
  const out: Ymd[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}
export function toDdMmYyyy(ymd: Ymd): string {
  const [y, m, d] = ymd.split("-");
  return `${d}-${m}-${y}`;
}
export function fromDdMmYyyy(s: string): Ymd {
  const [d, m, y] = s.split("-");
  return `${y}-${m}-${d}`;
}

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const MONTHS_SHORT = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

export function monthName(m: number) {
  return MONTHS[m - 1];
}
export function monthShort(m: number) {
  return MONTHS_SHORT[m - 1];
}
export function longDate(ymd: Ymd) {
  const d = new Date(`${ymd}T12:00:00Z`);
  return `${WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()} de ${MONTHS[d.getUTCMonth()]}`;
}
export function shortDate(ymd: Ymd) {
  const [, m, d] = ymd.split("-");
  return `${d}/${m}`;
}

export type PeriodKey = "hoje" | "ontem" | "7d" | "30d" | "mes";
export const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: "hoje", label: "Hoje" },
  { key: "ontem", label: "Ontem" },
  { key: "7d", label: "7 dias" },
  { key: "30d", label: "30 dias" },
  { key: "mes", label: "Mês" },
];

export interface Period {
  key: PeriodKey;
  fromYmd: Ymd;
  toYmd: Ymd; // inclusivo
  from: Date;
  to: Date; // exclusivo
  prevFrom: Date;
  prevTo: Date;
  prevLabel: string;
  title: string;
  hourly: boolean;
}

export function getPeriod(key: string | undefined): Period {
  const today = brToday();
  const k = (PERIODS.find((p) => p.key === key)?.key ?? "hoje") as PeriodKey;
  let fromYmd: Ymd, toYmd: Ymd, prevFromYmd: Ymd, prevToYmd: Ymd, title: string, prevLabel: string;

  switch (k) {
    case "ontem":
      fromYmd = toYmd = addDays(today, -1);
      prevFromYmd = prevToYmd = addDays(today, -2);
      title = `Ontem · ${longDate(fromYmd)}`;
      prevLabel = "anteontem";
      break;
    case "7d":
      fromYmd = addDays(today, -6);
      toYmd = today;
      prevFromYmd = addDays(today, -13);
      prevToYmd = addDays(today, -7);
      title = `Últimos 7 dias · ${shortDate(fromYmd)} a ${shortDate(toYmd)}`;
      prevLabel = "7 dias antes";
      break;
    case "30d":
      fromYmd = addDays(today, -29);
      toYmd = today;
      prevFromYmd = addDays(today, -59);
      prevToYmd = addDays(today, -30);
      title = `Últimos 30 dias · ${shortDate(fromYmd)} a ${shortDate(toYmd)}`;
      prevLabel = "30 dias antes";
      break;
    case "mes": {
      fromYmd = today.slice(0, 8) + "01";
      toYmd = today;
      const n = daysBetween(fromYmd, toYmd).length;
      const prevStart = prevMonthStart(fromYmd);
      prevFromYmd = prevStart;
      prevToYmd = minYmd(addDays(prevStart, n - 1), addDays(fromYmd, -1));
      const m = Number(fromYmd.slice(5, 7));
      title = `${capitalize(monthName(m))} · 1 a ${Number(toYmd.slice(8))}`;
      prevLabel = "mês anterior";
      break;
    }
    default:
      fromYmd = toYmd = today;
      prevFromYmd = prevToYmd = addDays(today, -1);
      title = `Hoje · ${longDate(today)}`;
      prevLabel = "ontem";
  }

  return {
    key: k,
    fromYmd,
    toYmd,
    from: startOf(fromYmd),
    to: startOf(addDays(toYmd, 1)),
    prevFrom: startOf(prevFromYmd),
    prevTo: startOf(addDays(prevToYmd, 1)),
    prevLabel,
    title,
    hourly: k === "hoje" || k === "ontem",
  };
}

export function prevMonthStart(firstOfMonth: Ymd): Ymd {
  const [y, m] = firstOfMonth.split("-").map(Number);
  const py = m === 1 ? y - 1 : y;
  const pm = m === 1 ? 12 : m - 1;
  return `${py}-${String(pm).padStart(2, "0")}-01`;
}
export function nextMonthStart(firstOfMonth: Ymd): Ymd {
  const [y, m] = firstOfMonth.split("-").map(Number);
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  return `${ny}-${String(nm).padStart(2, "0")}-01`;
}
export function minYmd(a: Ymd, b: Ymd) {
  return a < b ? a : b;
}
export function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
