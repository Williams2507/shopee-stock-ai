import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { ShopeeShopClient, ShopeeError, chunk, pool, type ShopRef } from "./client";
import { addDays, brToday, fromDdMmYyyy, toDdMmYyyy } from "@/lib/dates";

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Status em que o valor do repasse não muda mais. */
const FINAL_STATUSES = new Set(["COMPLETED", "CANCELLED"]);

export async function loadShopRef(shopUuid: string): Promise<ShopRef & { tax_rate: number }> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("shops")
    .select("id, shopee_shop_id, tax_rate")
    .eq("id", shopUuid)
    .single();
  if (error || !data) throw new Error("Loja não encontrada");
  return { id: data.id, shopee_shop_id: Number(data.shopee_shop_id), tax_rate: Number(data.tax_rate) };
}

// =====================================================================
// Loja
// =====================================================================
export async function syncShopInfo(shop: ShopRef) {
  const api = new ShopeeShopClient(shop);
  const info = await api.get("/api/v2/shop/get_shop_info");
  let logo: string | null = null;
  try {
    const profile = await api.get("/api/v2/shop/get_profile");
    logo = profile?.response?.shop_logo || null;
  } catch {
    /* opcional */
  }
  const admin = createAdminClient();
  await admin
    .from("shops")
    .update({
      shop_name: info.shop_name ?? null,
      region: info.region ?? null,
      logo_url: logo,
      auth_expires_at: info.expire_time ? new Date(info.expire_time * 1000).toISOString() : null,
      status: "connected",
    })
    .eq("id", shop.id);
  return info;
}

// =====================================================================
// Produtos e variações (com imagens)
// =====================================================================
export async function syncProducts(shop: ShopRef) {
  const api = new ShopeeShopClient(shop);
  const admin = createAdminClient();

  // 1) todos os item_id ativos
  const itemIds: number[] = [];
  for (const status of ["NORMAL", "UNLIST"]) {
    let offset = 0;
    for (let guard = 0; guard < 200; guard++) {
      const r = await api.get("/api/v2/product/get_item_list", { offset, page_size: 100, item_status: status });
      for (const it of r.response?.item ?? []) itemIds.push(Number(it.item_id));
      if (!r.response?.has_next_page) break;
      offset = r.response.next_offset;
    }
  }

  // 2) dados básicos em lotes de 50
  const rows: any[] = [];
  const withModels: any[] = [];
  for (const ids of chunk(itemIds, 50)) {
    const r = await api.get("/api/v2/product/get_item_base_info", { item_id_list: ids });
    for (const it of r.response?.item_list ?? []) {
      const image = it.image?.image_url_list?.[0] ?? null;
      if (it.has_model) {
        withModels.push({ ...it, _image: image });
      } else {
        rows.push({
          shop_id: shop.id,
          item_id: Number(it.item_id),
          model_id: 0,
          name: it.item_name,
          model_name: null,
          sku: it.item_sku || null,
          image_url: image,
          price: num(it.price_info?.[0]?.current_price),
          stock: num(it.stock_info_v2?.summary_info?.total_available_stock ?? it.stock_info?.[0]?.normal_stock),
          item_status: it.item_status,
          updated_at: new Date().toISOString(),
        });
      }
    }
  }

  // 3) variações
  await pool(withModels, 4, async (it) => {
    const r = await api.get("/api/v2/product/get_model_list", { item_id: it.item_id });
    const tiers: any[] = r.response?.tier_variation ?? [];
    for (const m of r.response?.model ?? []) {
      const idx: number[] = m.tier_index ?? [];
      const modelName = idx.map((ti, level) => tiers[level]?.option_list?.[ti]?.option).filter(Boolean).join(" / ");
      const optImage = tiers[0]?.option_list?.[idx[0]]?.image?.image_url;
      rows.push({
        shop_id: shop.id,
        item_id: Number(it.item_id),
        model_id: Number(m.model_id),
        name: it.item_name,
        model_name: modelName || null,
        sku: m.model_sku || it.item_sku || null,
        image_url: optImage || it._image,
        price: num(m.price_info?.[0]?.current_price),
        stock: num(m.stock_info_v2?.summary_info?.total_available_stock ?? m.stock_info?.[0]?.normal_stock),
        item_status: it.item_status,
        updated_at: new Date().toISOString(),
      });
    }
  });

  for (const part of chunk(rows, 500)) {
    const { error } = await admin.from("products").upsert(part, { onConflict: "shop_id,item_id,model_id" });
    if (error) throw error;
  }
  await admin.from("shops").update({ last_sync_products: new Date().toISOString() }).eq("id", shop.id);
  return { products: rows.length };
}

// =====================================================================
// Pedidos
// =====================================================================

/** Lista order_sn alterados/criados no intervalo (a Shopee aceita no máx. 15 dias por chamada). */
async function listOrderSns(api: ShopeeShopClient, from: Date, to: Date, field: "create_time" | "update_time") {
  const sns: string[] = [];
  const MAX = 15 * 24 * 3600;
  let start = Math.floor(from.getTime() / 1000);
  const end = Math.floor(to.getTime() / 1000);
  while (start < end) {
    const winEnd = Math.min(start + MAX - 1, end);
    let cursor = "";
    for (let guard = 0; guard < 500; guard++) {
      const r = await api.get("/api/v2/order/get_order_list", {
        time_range_field: field,
        time_from: start,
        time_to: winEnd,
        page_size: 100,
        cursor,
      });
      for (const o of r.response?.order_list ?? []) sns.push(String(o.order_sn));
      if (!r.response?.more) break;
      cursor = r.response.next_cursor;
    }
    start = winEnd + 1;
  }
  return Array.from(new Set(sns));
}

/** Busca detalhes e grava pedidos + itens. Retorna quantos foram gravados. */
export async function upsertOrdersBySn(shop: ShopRef, sns: string[]) {
  if (!sns.length) return 0;
  const api = new ShopeeShopClient(shop);
  const admin = createAdminClient();
  let saved = 0;

  for (const batch of chunk(sns, 50)) {
    const r = await api.get("/api/v2/order/get_order_detail", {
      order_sn_list: batch,
      response_optional_fields: "item_list,total_amount,pay_time,order_status",
    });
    const list: any[] = r.response?.order_list ?? [];
    if (!list.length) continue;

    const { data: existing } = await admin
      .from("orders")
      .select("id, order_sn, status, escrow_final")
      .eq("shop_id", shop.id)
      .in("order_sn", list.map((o) => o.order_sn));
    const existingMap = new Map((existing ?? []).map((e) => [e.order_sn, e]));

    const orderRows = list.map((o) => {
      const gross = (o.item_list ?? []).reduce(
        (s: number, it: any) => s + num(it.model_discounted_price) * num(it.model_quantity_purchased || 1),
        0,
      );
      const prev = existingMap.get(o.order_sn);
      return {
        shop_id: shop.id,
        order_sn: o.order_sn,
        status: o.order_status,
        created_at: new Date(o.create_time * 1000).toISOString(),
        updated_at: new Date((o.update_time ?? o.create_time) * 1000).toISOString(),
        gross: round2(gross),
        // status mudou → buscar o repasse de novo
        escrow_final: prev && prev.status === o.order_status ? prev.escrow_final : false,
      };
    });

    const { data: upserted, error } = await admin
      .from("orders")
      .upsert(orderRows, { onConflict: "shop_id,order_sn" })
      .select("id, order_sn");
    if (error) throw error;
    const idBySn = new Map((upserted ?? []).map((u) => [u.order_sn, u.id]));

    // itens só para pedidos novos (preserva o custo da época dos antigos)
    const itemRows: any[] = [];
    for (const o of list) {
      if (existingMap.has(o.order_sn)) continue;
      const orderId = idBySn.get(o.order_sn);
      if (!orderId) continue;
      for (const it of o.item_list ?? []) {
        itemRows.push({
          order_id: orderId,
          shop_id: shop.id,
          item_id: Number(it.item_id),
          model_id: Number(it.model_id || 0),
          name: it.item_name,
          model_name: it.model_name || null,
          sku: it.model_sku || it.item_sku || null,
          image_url: it.image_info?.image_url ?? null,
          quantity: num(it.model_quantity_purchased || 1),
          unit_price: num(it.model_discounted_price),
        });
      }
    }
    if (itemRows.length) {
      const { error: e2 } = await admin.from("order_items").insert(itemRows);
      if (e2) throw e2;
    }
    saved += list.length;
  }
  return saved;
}

export async function syncOrders(shop: ShopRef, opts: { from: Date; to?: Date; field?: "create_time" | "update_time" }) {
  const api = new ShopeeShopClient(shop);
  const sns = await listOrderSns(api, opts.from, opts.to ?? new Date(), opts.field ?? "update_time");
  const saved = await upsertOrdersBySn(shop, sns);
  const admin = createAdminClient();
  await admin.from("shops").update({ last_sync_orders: new Date().toISOString() }).eq("id", shop.id);
  await admin.rpc("recalc_orders", { p_shop: shop.id });
  return { orders: saved };
}

// =====================================================================
// Repasse (escrow): comissão, taxas, frete e ajustes reais de cada pedido
// =====================================================================
export async function syncEscrow(shop: ShopRef, limit = 120) {
  const api = new ShopeeShopClient(shop);
  const admin = createAdminClient();

  const { data: pending, count } = await admin
    .from("orders")
    .select("id, order_sn, status, gross", { count: "exact" })
    .eq("shop_id", shop.id)
    .eq("escrow_final", false)
    .neq("status", "UNPAID")
    .order("created_at", { ascending: false })
    .limit(limit);

  let done = 0;
  await pool(pending ?? [], 5, async (o) => {
    if (o.status === "CANCELLED") {
      await admin
        .from("orders")
        .update({
          escrow_synced: true,
          escrow_final: true,
          escrow_amount: 0,
          commission_fee: 0,
          service_fee: 0,
          transaction_fee: 0,
          shipping_seller: 0,
          adjustments: 0,
        })
        .eq("id", o.id);
      done++;
      return;
    }
    try {
      const r = await api.get("/api/v2/payment/get_escrow_detail", { order_sn: o.order_sn });
      const inc = r.response?.order_income ?? {};
      const gross = num(o.gross);
      const commission = num(inc.commission_fee);
      const service = num(inc.service_fee);
      const transaction = num(inc.seller_transaction_fee);
      // final_shipping_fee: negativo quando o vendedor paga frete
      const shipping = Math.max(0, -num(inc.final_shipping_fee)) + num(inc.reverse_shipping_fee);
      const escrow = inc.escrow_amount !== undefined ? num(inc.escrow_amount) : null;
      const adjustments = escrow === null ? 0 : escrow - (gross - commission - service - transaction - shipping);

      await admin
        .from("orders")
        .update({
          escrow_synced: escrow !== null,
          escrow_final: FINAL_STATUSES.has(o.status),
          escrow_amount: escrow,
          commission_fee: round2(commission),
          service_fee: round2(service),
          transaction_fee: round2(transaction),
          shipping_seller: round2(shipping),
          adjustments: round2(adjustments),
        })
        .eq("id", o.id);
      done++;
    } catch (e) {
      // pedido muito novo pode ainda não ter repasse: tenta na próxima rodada
      if (!(e instanceof ShopeeError)) throw e;
    }
  });

  await admin.from("shops").update({ last_sync_escrow: new Date().toISOString() }).eq("id", shop.id);
  const remaining = Math.max(0, (count ?? 0) - (pending?.length ?? 0));
  return { escrow: done, remaining };
}

// =====================================================================
// Shopee Ads
// =====================================================================
function adsMetrics(m: any) {
  return {
    expense: round2(num(m.expense)),
    impressions: Math.round(num(m.impression ?? m.impressions)),
    clicks: Math.round(num(m.clicks)),
    broad_gmv: round2(num(m.broad_gmv)),
    broad_order: Math.round(num(m.broad_order)),
    direct_gmv: round2(num(m.direct_gmv)),
    direct_order: Math.round(num(m.direct_order)),
  };
}

export async function syncAds(shop: ShopRef, days = 30) {
  const api = new ShopeeShopClient(shop);
  const admin = createAdminClient();
  const end = brToday();
  const start = addDays(end, -(days - 1));

  try {
    // Desempenho diário da loja inteira
    const daily = await api.get("/api/v2/ads/get_all_cpc_ads_daily_performance", {
      start_date: toDdMmYyyy(start),
      end_date: toDdMmYyyy(end),
    });
    const dailyList: any[] = Array.isArray(daily.response) ? daily.response : daily.response?.list ?? [];
    const dailyRows = dailyList.map((d) => ({ shop_id: shop.id, date: fromDdMmYyyy(d.date), ...adsMetrics(d) }));
    if (dailyRows.length) {
      const { error } = await admin.from("ads_daily").upsert(dailyRows, { onConflict: "shop_id,date" });
      if (error) throw error;
    }

    // Campanhas de produto
    const ids: number[] = [];
    let offset = 0;
    for (let guard = 0; guard < 50; guard++) {
      const r = await api.get("/api/v2/ads/get_product_level_campaign_id_list", { ad_type: "", offset, limit: 100 });
      for (const c of r.response?.campaign_list ?? []) ids.push(Number(c.campaign_id));
      if (!r.response?.has_next_page) break;
      offset += 100;
    }

    const campaignRows: any[] = [];
    const perfRows: any[] = [];
    for (const part of chunk(ids, 100)) {
      const info = await api.get("/api/v2/ads/get_product_level_campaign_setting_info", {
        info_type_list: "1,2,3,4",
        campaign_id_list: part,
      });
      for (const c of info.response?.campaign_list ?? []) {
        const ci = c.common_info ?? {};
        campaignRows.push({
          shop_id: shop.id,
          campaign_id: Number(c.campaign_id),
          name: ci.ad_name ?? `Campanha ${c.campaign_id}`,
          ad_type: ci.ad_type ?? null,
          placement: ci.campaign_placement ?? null,
          status: ci.campaign_status ?? null,
          daily_budget: ci.campaign_budget != null ? num(ci.campaign_budget) : null,
          item_ids: (ci.item_id_list ?? []).map(Number),
          updated_at: new Date().toISOString(),
        });
      }

      const perf = await api.get("/api/v2/ads/get_product_campaign_daily_performance", {
        start_date: toDdMmYyyy(start),
        end_date: toDdMmYyyy(end),
        campaign_id_list: part,
      });
      const blocks: any[] = Array.isArray(perf.response) ? perf.response : [perf.response ?? {}];
      for (const b of blocks) {
        for (const c of b.campaign_list ?? []) {
          for (const m of c.metrics_list ?? []) {
            perfRows.push({ shop_id: shop.id, campaign_id: Number(c.campaign_id), date: fromDdMmYyyy(m.date), ...adsMetrics(m) });
          }
        }
      }
    }
    if (campaignRows.length) {
      const { error } = await admin.from("ads_campaigns").upsert(campaignRows, { onConflict: "shop_id,campaign_id" });
      if (error) throw error;
    }
    for (const part of chunk(perfRows, 500)) {
      const { error } = await admin.from("ads_campaign_daily").upsert(part, { onConflict: "shop_id,campaign_id,date" });
      if (error) throw error;
    }

    await admin.from("shops").update({ ads_status: "ok", last_sync_ads: new Date().toISOString() }).eq("id", shop.id);
    return { adsDays: dailyRows.length, campaigns: campaignRows.length };
  } catch (e) {
    if (e instanceof ShopeeError && (e.isPermission || /ads|access_deny|deny/i.test(e.code))) {
      await admin.from("shops").update({ ads_status: "no_permission", last_error: e.message }).eq("id", shop.id);
      return { adsDays: 0, campaigns: 0, adsError: e.message };
    }
    throw e;
  }
}

// =====================================================================
// Orquestração
// =====================================================================
export type SyncStep = "shop" | "products" | "orders" | "escrow" | "ads";

/** Sincronização inicial: pedidos desde o início do mês anterior (para o DRE comparar). */
export function initialOrdersFrom(): Date {
  const today = brToday();
  const [y, m] = today.split("-").map(Number);
  const py = m === 1 ? y - 1 : y;
  const pm = m === 1 ? 12 : m - 1;
  return new Date(`${py}-${String(pm).padStart(2, "0")}-01T00:00:00-03:00`);
}

export async function runStep(shopUuid: string, step: SyncStep, opts: { full?: boolean } = {}) {
  const shop = await loadShopRef(shopUuid);
  const admin = createAdminClient();
  try {
    let result: Record<string, unknown>;
    switch (step) {
      case "shop":
        await syncShopInfo(shop);
        result = {};
        break;
      case "products":
        result = await syncProducts(shop);
        break;
      case "orders": {
        const { data } = await admin.from("shops").select("last_sync_orders").eq("id", shop.id).single();
        const last = data?.last_sync_orders ? new Date(data.last_sync_orders) : null;
        const from =
          opts.full || !last ? initialOrdersFrom() : new Date(last.getTime() - 30 * 60 * 1000); // margem de 30 min
        result = await syncOrders(shop, { from, field: opts.full || !last ? "create_time" : "update_time" });
        break;
      }
      case "escrow":
        result = await syncEscrow(shop);
        break;
      case "ads":
        result = await syncAds(shop, opts.full ? 60 : 7);
        break;
    }
    await admin.from("shops").update({ last_error: null }).eq("id", shop.id);
    return { ok: true, ...result };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await admin.from("shops").update({ last_error: `${step}: ${msg}` }).eq("id", shop.id);
    return { ok: false, error: msg };
  }
}
