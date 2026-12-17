import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyPush } from "@/lib/shopee/client";
import { upsertOrdersBySn, syncEscrow } from "@/lib/shopee/sync";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Push da Shopee (Live Push). Configure no console:
 *   URL: https://SEU_DOMINIO/api/shopee/webhook
 *   Eventos: order_status_push (código 3)
 */
export async function POST(request: Request) {
  const raw = await request.text();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
  const url = `${appUrl}/api/shopee/webhook`;
  if (!verifyPush(url, raw, request.headers.get("authorization"))) {
    return NextResponse.json({ error: "assinatura inválida" }, { status: 401 });
  }

  let msg: any;
  try {
    msg = JSON.parse(raw);
  } catch {
    return new NextResponse(null, { status: 200 });
  }

  try {
    if (msg.code === 3 && msg.data?.ordersn) {
      const admin = createAdminClient();
      const { data: shop } = await admin
        .from("shops")
        .select("id, shopee_shop_id")
        .eq("shopee_shop_id", msg.shop_id)
        .eq("status", "connected")
        .maybeSingle();
      if (shop) {
        const ref = { id: shop.id, shopee_shop_id: Number(shop.shopee_shop_id) };
        await upsertOrdersBySn(ref, [String(msg.data.ordersn)]);
        await admin.rpc("recalc_orders", { p_shop: shop.id });
        await syncEscrow(ref, 10);
      }
    }
  } catch (e) {
    console.error("webhook shopee", e);
  }
  // A Shopee espera 200 rápido; erros são recuperados pelo cron.
  return new NextResponse(null, { status: 200 });
}
