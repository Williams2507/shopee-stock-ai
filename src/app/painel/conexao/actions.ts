"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { assertOwnShop, SHOP_COOKIE } from "@/lib/shop";
import { createAdminClient } from "@/lib/supabase/admin";

export async function disconnectShop(form: FormData) {
  const shopId = String(form.get("shopId") || "");
  if (!(await assertOwnShop(shopId))) return;
  const admin = createAdminClient();
  await admin.from("shop_tokens").delete().eq("shop_id", shopId);
  await admin.from("shops").update({ status: "disconnected" }).eq("id", shopId);
  cookies().delete(SHOP_COOKIE);
  revalidatePath("/painel", "layout");
}
