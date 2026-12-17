import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export interface Shop {
  id: string;
  shopee_shop_id: number;
  shop_name: string | null;
  region: string | null;
  logo_url: string | null;
  status: string;
  ads_status: string;
  tax_rate: number;
  packaging_cost: number;
  auth_expires_at: string | null;
  last_sync_orders: string | null;
  last_sync_escrow: string | null;
  last_sync_products: string | null;
  last_sync_ads: string | null;
  last_error: string | null;
}

export const SHOP_COOKIE = "mp_shop";

/** Usuário logado + loja ativa (ou null se ainda não conectou). */
export async function getContext() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: shops } = await supabase
    .from("shops")
    .select("*")
    .neq("status", "disconnected")
    .order("created_at", { ascending: true });

  const list = (shops ?? []).map((s) => ({
    ...s,
    tax_rate: Number(s.tax_rate),
    packaging_cost: Number(s.packaging_cost),
  })) as Shop[];
  const wanted = cookies().get(SHOP_COOKIE)?.value;
  const shop = list.find((s) => s.id === wanted) ?? list[0] ?? null;

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single();

  return { supabase, user, shop, shops: list, profile };
}

/** Garante que a loja pertence ao usuário logado (para rotas de API e actions). */
export async function assertOwnShop(shopId: string) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("shops").select("id").eq("id", shopId).eq("user_id", user.id).single();
  return data ? user : null;
}
