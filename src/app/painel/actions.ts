"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { SHOP_COOKIE, assertOwnShop } from "@/lib/shop";

export async function switchShop(form: FormData) {
  const id = String(form.get("shopId") || "");
  if (!(await assertOwnShop(id))) return;
  cookies().set(SHOP_COOKIE, id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/painel", "layout");
}
