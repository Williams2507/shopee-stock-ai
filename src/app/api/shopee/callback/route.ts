import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getTokenByCode, saveTokens } from "@/lib/shopee/client";
import { syncShopInfo } from "@/lib/shopee/sync";
import { SHOP_COOKIE } from "@/lib/shop";

export const dynamic = "force-dynamic";

/** A Shopee volta aqui com ?code=...&shop_id=... depois que o vendedor autoriza. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || url.origin;
  const fail = (msg: string) =>
    NextResponse.redirect(`${appUrl}/painel/conexao?erro=${encodeURIComponent(msg)}`);

  const code = url.searchParams.get("code");
  const shopId = Number(url.searchParams.get("shop_id"));
  if (!code || !shopId) {
    return fail("A Shopee não devolveu a autorização da loja. Tente de novo (contas principais/merchant não são suportadas ainda).");
  }

  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(`${appUrl}/login?next=/painel/conexao`);

  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("shops")
    .select("id, user_id")
    .eq("shopee_shop_id", shopId)
    .maybeSingle();
  if (existing && existing.user_id !== user.id) {
    return fail("Esta loja já está conectada em outra conta do MargemPro.");
  }

  try {
    const tokens = await getTokenByCode(code, shopId);

    const { data: shop, error } = await admin
      .from("shops")
      .upsert(
        { user_id: user.id, shopee_shop_id: shopId, status: "connected", last_error: null },
        { onConflict: "shopee_shop_id" },
      )
      .select("id, shopee_shop_id")
      .single();
    if (error || !shop) throw error ?? new Error("Falha ao salvar loja");

    await saveTokens(shop.id, tokens);
    await syncShopInfo({ id: shop.id, shopee_shop_id: Number(shop.shopee_shop_id) });

    cookies().set(SHOP_COOKIE, shop.id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
    return NextResponse.redirect(`${appUrl}/painel/conexao?conectado=1`);
  } catch (e) {
    return fail(`Não foi possível conectar: ${(e as Error).message}`);
  }
}
