const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const dec1 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const dec2 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const money = (v: number) => brl.format(v || 0).replace(/ /g, " ");
export const moneySigned = (v: number) => (v < 0 ? `−${money(-v)}` : money(v));
export const minus = (v: number) => (v === 0 ? money(0) : `−${money(Math.abs(v))}`);
export const pct = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? "—" : `${dec1.format(v * 100)}%`);
export const num1 = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? "—" : dec1.format(v));
export const num2 = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? "—" : dec2.format(v));
export const safeDiv = (a: number, b: number) => (b ? a / b : 0);

/** "há 3 min", "há 2 h", "há 4 dias" */
export function timeAgo(iso: string | null | undefined) {
  if (!iso) return "nunca";
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "agora";
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  return `há ${Math.floor(s / 86400)} dias`;
}

export function hhmm(iso: string | null | undefined) {
  if (!iso) return "—";
  const d = new Date(new Date(iso).getTime() - 3 * 3600 * 1000);
  return d.toISOString().slice(11, 16);
}

/** "12,50" | "12.50" -> 12.5 ; vazio -> null */
export function parseBR(s: string): number | null {
  const t = s.trim().replace(/[R$\s%]/g, "");
  if (!t) return null;
  const norm = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t;
  const v = Number(norm);
  return Number.isFinite(v) ? v : null;
}
export const inputBR = (v: number | null | undefined, digits = 2) =>
  v === null || v === undefined ? "" : v.toFixed(digits).replace(".", ",");
