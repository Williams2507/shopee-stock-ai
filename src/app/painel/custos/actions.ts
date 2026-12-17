"use server";

import { revalidatePath } from "next/cache";
import { assertOwnShop } from "@/lib/shop";
import { createAdminClient } from "@/lib/supabase/admin";
import { brToday, startOf } from "@/lib/dates";

export interface CostChange {
  item_id: number;
  model_id: number;
  cost: number | null;
  tax_rate: number | null; // fração (0.06) ou null = padrão da loja
}

export interface SavePayload {
  shopId: string;
  taxRate: number; // fração
  packaging: number;
  items: CostChange[];
}

export async function saveCosts(p: SavePayload): Promise<{ ok: boolean; error?: string; saved?: number }> {
  if (!(await assertOwnShop(p.shopId))) return { ok: false, error: "Sem acesso a esta loja" };
  if (!(p.taxRate >= 0 && p.taxRate < 1) || !(p.packaging >= 0)) return { ok: false, error: "Valores inválidos" };

  const admin = createAdminClient();
  const monthStart = startOf(brToday().slice(0, 8) + "01").toISOString();

  const { data: shop } = await admin.from("shops").select("tax_rate, packaging_cost").eq("id", p.shopId).single();
  let resetTax = false;
  let resetPackaging = false;
  if (shop && Number(shop.tax_rate) !== p.taxRate) resetTax = true;
  if (shop && Number(shop.packaging_cost) !== p.packaging) resetPackaging = true;
  if (resetTax || resetPackaging) {
    await admin.from("shops").update({ tax_rate: p.taxRate, packaging_cost: p.packaging }).eq("id", p.shopId);
  }

  let saved = 0;
  for (const it of p.items) {
    if (it.cost !== null && !(it.cost >= 0)) continue;
    const { data: cur } = await admin
      .from("products")
      .select("cost, tax_rate")
      .eq("shop_id", p.shopId)
      .eq("item_id", it.item_id)
      .eq("model_id", it.model_id)
      .single();
    if (!cur) continue;
    const curCost = cur.cost === null ? null : Number(cur.cost);
    const curTax = cur.tax_rate === null ? null : Number(cur.tax_rate);
    if (curCost === it.cost && curTax === it.tax_rate) continue;

    await admin
      .from("products")
      .update({ cost: it.cost, tax_rate: it.tax_rate })
      .eq("shop_id", p.shopId)
      .eq("item_id", it.item_id)
      .eq("model_id", it.model_id);

    if (it.cost !== null && curCost !== it.cost) {
      const { count } = await admin
        .from("product_cost_history")
        .select("id", { count: "exact", head: true })
        .eq("shop_id", p.shopId)
        .eq("item_id", it.item_id)
        .eq("model_id", it.model_id);
      // Primeiro custo vale para todo o histórico; mudanças valem a partir de agora.
      await admin.from("product_cost_history").insert({
        shop_id: p.shopId,
        item_id: it.item_id,
        model_id: it.model_id,
        cost: it.cost,
        valid_from: count ? new Date().toISOString() : new Date(0).toISOString(),
      });
    }
    if (curTax !== it.tax_rate) resetTax = true;
    saved++;
  }

  // Imposto e embalagem do mês aberto passam a usar os valores novos
  if (resetTax) {
    await admin.from("orders").update({ tax_amount: null }).eq("shop_id", p.shopId).gte("created_at", monthStart);
  }
  if (resetPackaging) {
    await admin.from("orders").update({ packaging_cost: null }).eq("shop_id", p.shopId).gte("created_at", monthStart);
  }
  const { error } = await admin.rpc("recalc_orders", { p_shop: p.shopId });
  if (error) return { ok: false, error: error.message };

  revalidatePath("/painel", "layout");
  return { ok: true, saved };
}
