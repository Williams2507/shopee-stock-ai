"use server";

import { revalidatePath } from "next/cache";
import { assertOwnShop } from "@/lib/shop";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseBR } from "@/lib/format";

export async function addExpense(form: FormData) {
  const shopId = String(form.get("shopId") || "");
  const month = String(form.get("month") || "");
  const name = String(form.get("name") || "").trim();
  const amount = parseBR(String(form.get("amount") || ""));
  if (!(await assertOwnShop(shopId)) || !/^\d{4}-\d{2}-01$/.test(month) || !name || amount === null || amount < 0) return;
  const admin = createAdminClient();
  const rows = [{ shop_id: shopId, month, name, amount }];
  // "Repetir nos próximos meses"
  if (form.get("repeat")) {
    let [y, m] = month.split("-").map(Number);
    for (let i = 0; i < 11; i++) {
      m++;
      if (m > 12) { m = 1; y++; }
      rows.push({ shop_id: shopId, month: `${y}-${String(m).padStart(2, "0")}-01`, name, amount });
    }
  }
  await admin.from("fixed_expenses").insert(rows);
  revalidatePath("/painel/dre");
}

export async function removeExpense(form: FormData) {
  const shopId = String(form.get("shopId") || "");
  const id = String(form.get("id") || "");
  if (!(await assertOwnShop(shopId))) return;
  const admin = createAdminClient();
  await admin.from("fixed_expenses").delete().eq("id", id).eq("shop_id", shopId);
  revalidatePath("/painel/dre");
}

export async function copyPreviousMonth(form: FormData) {
  const shopId = String(form.get("shopId") || "");
  const month = String(form.get("month") || "");
  const prev = String(form.get("prev") || "");
  if (!(await assertOwnShop(shopId))) return;
  const admin = createAdminClient();
  const { data } = await admin.from("fixed_expenses").select("name, amount").eq("shop_id", shopId).eq("month", prev);
  if (data?.length) {
    await admin.from("fixed_expenses").insert(data.map((d) => ({ shop_id: shopId, month, name: d.name, amount: d.amount })));
  }
  revalidatePath("/painel/dre");
}
