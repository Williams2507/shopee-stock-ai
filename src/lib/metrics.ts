import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Shop } from "@/lib/shop";
import { addDays, hourOf, ymdOf, type Ymd } from "@/lib/dates";

export interface OrderItemRow {
  item_id: number;
  model_id: number;
  name: string | null;
  model_name: string | null;
  sku: string | null;
  image_url: string | null;
  quantity: number;
  unit_price: number;
  unit_cost: number | null;
}

export interface OrderRow {
  id: string;
  order_sn: string;
  status: string;
  created_at: string;
  gross: number;
  escrow_synced: boolean;
  escrow_amount: number | null;
  commission_fee: number;
  service_fee: number;
  transaction_fee: number;
  shipping_seller: number;
  adjustments: number;
  product_cost: number | null;
  packaging_cost: number | null;
  tax_amount: number | null;
  order_items: OrderItemRow[];
}

export const CANCEL_STATUSES = new Set(["CANCELLED", "IN_CANCEL"]);
export const RETURN_STATUSES = new Set(["TO_RETURN"]);

const n = (v: unknown) => Number(v ?? 0) || 0;

/** Busca pedidos (com itens) num intervalo, paginando de 1000 em 1000. */
export async function fetchOrders(supabase: SupabaseClient, shopId: string, from: Date, to: Date): Promise<OrderRow[]> {
  const out: OrderRow[] = [];
  for (let page = 0; page < 50; page++) {
    const { data, error } = await supabase
      .from("orders")
      .select(
        "id, order_sn, status, created_at, gross, escrow_synced, escrow_amount, commission_fee, service_fee, transaction_fee, shipping_seller, adjustments, product_cost, packaging_cost, tax_amount, order_items(item_id, model_id, name, model_name, sku, image_url, quantity, unit_price, unit_cost)",
      )
      .eq("shop_id", shopId)
      .neq("status", "UNPAID")
      .gte("created_at", from.toISOString())
      .lt("created_at", to.toISOString())
      .order("created_at", { ascending: false })
      .range(page * 1000, page * 1000 + 999);
    if (error) throw error;
    out.push(...((data ?? []) as unknown as OrderRow[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

/** Taxa média real da Shopee (comissão + serviço + transação) sobre a venda, últimos 60 dias. */
export async function storeFeeRate(supabase: SupabaseClient, shopId: string): Promise<number> {
  const since = new Date(Date.now() - 60 * 24 * 3600 * 1000).toISOString();
  const { data } = await supabase
    .from("orders")
    .select("gross, commission_fee, service_fee, transaction_fee")
    .eq("shop_id", shopId)
    .eq("escrow_synced", true)
    .not("status", "in", "(CANCELLED,IN_CANCEL,UNPAID)")
    .gte("created_at", since)
    .limit(5000);
  let g = 0,
    f = 0;
  for (const o of data ?? []) {
    g += n(o.gross);
    f += n(o.commission_fee) + n(o.service_fee) + n(o.transaction_fee);
  }
  return g > 0 ? f / g : 0.2;
}

export interface OrderCalc {
  order: OrderRow;
  kind: "active" | "cancel" | "return";
  gross: number;
  fees: number;
  shipping: number;
  adjustments: number;
  cost: number;
  packaging: number;
  tax: number;
  profit: number; // antes de Ads
  missingCost: boolean;
  estimated: boolean; // repasse ainda não veio
}

export function calcOrder(o: OrderRow, shop: Shop, feeRate: number): OrderCalc {
  const gross = n(o.gross);
  const kind = CANCEL_STATUSES.has(o.status) ? "cancel" : RETURN_STATUSES.has(o.status) ? "return" : "active";
  if (kind !== "active") {
    return { order: o, kind, gross, fees: 0, shipping: 0, adjustments: 0, cost: 0, packaging: 0, tax: 0, profit: 0, missingCost: false, estimated: false };
  }
  const estimated = !o.escrow_synced;
  const fees = estimated ? gross * feeRate : n(o.commission_fee) + n(o.service_fee) + n(o.transaction_fee);
  const shipping = n(o.shipping_seller);
  const adjustments = n(o.adjustments);
  const missingCost = o.product_cost === null;
  const cost = missingCost
    ? (o.order_items ?? []).reduce((s, it) => s + (it.unit_cost === null ? 0 : n(it.unit_cost) * n(it.quantity)), 0)
    : n(o.product_cost);
  const packaging = o.packaging_cost === null ? shop.packaging_cost : n(o.packaging_cost);
  const tax = o.tax_amount === null ? gross * shop.tax_rate : n(o.tax_amount);
  const profit = gross - fees - shipping + adjustments - cost - packaging - tax;
  return { order: o, kind, gross, fees, shipping, adjustments, cost, packaging, tax, profit, missingCost, estimated };
}

export interface Summary {
  grossAll: number;
  cancelGross: number;
  cancelCount: number;
  returnGross: number;
  returnCount: number;
  revenue: number;
  orders: number;
  cost: number;
  fees: number;
  shipping: number;
  adjustments: number;
  packaging: number;
  tax: number;
  profit: number; // antes de Ads
  missingCostOrders: number;
}

export function summarize(calcs: OrderCalc[]): Summary {
  const s: Summary = {
    grossAll: 0, cancelGross: 0, cancelCount: 0, returnGross: 0, returnCount: 0, revenue: 0, orders: 0,
    cost: 0, fees: 0, shipping: 0, adjustments: 0, packaging: 0, tax: 0, profit: 0, missingCostOrders: 0,
  };
  for (const c of calcs) {
    s.grossAll += c.gross;
    if (c.kind === "cancel") {
      s.cancelGross += c.gross;
      s.cancelCount++;
      continue;
    }
    if (c.kind === "return") {
      s.returnGross += c.gross;
      s.returnCount++;
      continue;
    }
    s.revenue += c.gross;
    s.orders++;
    s.cost += c.cost;
    s.fees += c.fees;
    s.shipping += c.shipping;
    s.adjustments += c.adjustments;
    s.packaging += c.packaging;
    s.tax += c.tax;
    s.profit += c.profit;
    if (c.missingCost) s.missingCostOrders++;
  }
  return s;
}

/** Lucro de cada item do pedido, rateando taxas/frete/ajustes pela participação na venda. */
export function itemProfits(c: OrderCalc) {
  const items = c.order.order_items ?? [];
  const total = items.reduce((s, it) => s + n(it.unit_price) * n(it.quantity), 0) || 1;
  return items.map((it) => {
    const sale = n(it.unit_price) * n(it.quantity);
    const share = sale / total;
    const cost = it.unit_cost === null ? 0 : n(it.unit_cost) * n(it.quantity);
    const profit = sale - (c.fees + c.shipping - c.adjustments + c.packaging + c.tax) * share - cost;
    return { item: it, sale, profit, fees: c.fees * share };
  });
}

export function topProducts(calcs: OrderCalc[], limit = 5) {
  const map = new Map<string, { name: string; image: string | null; profit: number; qty: number; sale: number }>();
  for (const c of calcs) {
    if (c.kind !== "active") continue;
    for (const ip of itemProfits(c)) {
      const key = `${ip.item.item_id}:${ip.item.model_id}`;
      const cur = map.get(key) ?? {
        name: ip.item.name + (ip.item.model_name ? ` (${ip.item.model_name})` : ""),
        image: ip.item.image_url,
        profit: 0,
        qty: 0,
        sale: 0,
      };
      cur.profit += ip.profit;
      cur.qty += n(ip.item.quantity);
      cur.sale += ip.sale;
      map.set(key, cur);
    }
  }
  return Array.from(map.values()).sort((a, b) => b.profit - a.profit).slice(0, limit);
}

/** Série por hora (0–23) ou por dia. */
export function profitSeries(calcs: OrderCalc[], hourly: boolean, days: Ymd[]) {
  if (hourly) {
    const arr = new Array(24).fill(0);
    for (const c of calcs) if (c.kind === "active") arr[hourOf(new Date(c.order.created_at))] += c.profit;
    return arr as number[];
  }
  const idx = new Map(days.map((d, i) => [d, i]));
  const arr = new Array(days.length).fill(0);
  for (const c of calcs) {
    if (c.kind !== "active") continue;
    const i = idx.get(ymdOf(new Date(c.order.created_at)));
    if (i !== undefined) arr[i] += c.profit;
  }
  return arr as number[];
}

export interface AdsTotals {
  expense: number;
  broad_gmv: number;
  broad_order: number;
  clicks: number;
  impressions: number;
  byDay: Map<Ymd, number>;
}

export async function adsTotals(supabase: SupabaseClient, shopId: string, fromYmd: Ymd, toYmd: Ymd): Promise<AdsTotals> {
  const { data } = await supabase
    .from("ads_daily")
    .select("date, expense, broad_gmv, broad_order, clicks, impressions")
    .eq("shop_id", shopId)
    .gte("date", fromYmd)
    .lte("date", toYmd);
  const t: AdsTotals = { expense: 0, broad_gmv: 0, broad_order: 0, clicks: 0, impressions: 0, byDay: new Map() };
  for (const d of data ?? []) {
    t.expense += n(d.expense);
    t.broad_gmv += n(d.broad_gmv);
    t.broad_order += n(d.broad_order);
    t.clicks += n(d.clicks);
    t.impressions += n(d.impressions);
    t.byDay.set(d.date, n(d.expense));
  }
  return t;
}

// ---------------------------------------------------------------------
// Margem por SKU (tela de Custos e ROAS mínimo)
// ---------------------------------------------------------------------
export interface ProductRow {
  id: string;
  item_id: number;
  model_id: number;
  name: string;
  model_name: string | null;
  sku: string | null;
  image_url: string | null;
  price: number;
  stock: number | null;
  item_status: string | null;
  cost: number | null;
  tax_rate: number | null;
}

export interface SkuMetric extends ProductRow {
  feeRate: number;
  effectiveTax: number;
  margin: number | null; // antes de Ads, fração
  roasMin: number | null;
  inAds: boolean;
}

export async function skuMetrics(supabase: SupabaseClient, shop: Shop): Promise<SkuMetric[]> {
  const [{ data: products }, { data: camps }, storeRate] = await Promise.all([
    supabase
      .from("products")
      .select("id, item_id, model_id, name, model_name, sku, image_url, price, stock, item_status, cost, tax_rate")
      .eq("shop_id", shop.id)
      .order("name"),
    supabase.from("ads_campaigns").select("item_ids, status").eq("shop_id", shop.id),
    storeFeeRate(supabase, shop.id),
  ]);

  // taxa real por SKU nos últimos 60 dias
  const since = new Date(Date.now() - 60 * 24 * 3600 * 1000);
  const orders = await fetchOrders(supabase, shop.id, since, new Date());
  const feeBySku = new Map<string, { fee: number; sale: number }>();
  for (const o of orders) {
    if (!o.escrow_synced) continue;
    const c = calcOrder(o, shop, storeRate);
    if (c.kind !== "active") continue;
    for (const ip of itemProfits(c)) {
      const key = `${ip.item.item_id}:${ip.item.model_id}`;
      const cur = feeBySku.get(key) ?? { fee: 0, sale: 0 };
      cur.fee += ip.fees;
      cur.sale += ip.sale;
      feeBySku.set(key, cur);
    }
  }

  const adsItems = new Set<number>();
  for (const c of camps ?? []) {
    if (c.status && !/ongoing|running|active/i.test(c.status)) continue;
    for (const id of c.item_ids ?? []) adsItems.add(Number(id));
  }

  return (products ?? []).map((p) => {
    const price = n(p.price);
    const fb = feeBySku.get(`${p.item_id}:${p.model_id}`);
    const feeRate = fb && fb.sale > 0 ? fb.fee / fb.sale : storeRate;
    const effectiveTax = p.tax_rate === null ? shop.tax_rate : n(p.tax_rate);
    const cost = p.cost === null ? null : n(p.cost);
    const margin = cost === null || price <= 0 ? null : 1 - feeRate - effectiveTax - (cost + shop.packaging_cost) / price;
    return {
      ...p,
      item_id: Number(p.item_id),
      model_id: Number(p.model_id),
      price,
      cost,
      tax_rate: p.tax_rate === null ? null : n(p.tax_rate),
      feeRate,
      effectiveTax,
      margin,
      roasMin: margin !== null && margin > 0 ? 1 / margin : null,
      inAds: adsItems.has(Number(p.item_id)),
    } as SkuMetric;
  });
}

export function lastNDays(toYmd: Ymd, count: number): Ymd[] {
  return Array.from({ length: count }, (_, i) => addDays(toYmd, i - count + 1));
}
