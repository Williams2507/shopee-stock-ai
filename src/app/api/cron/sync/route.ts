import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { runStep } from "@/lib/shopee/sync";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const HOUR = 3600 * 1000;

/**
 * Sincronização automática de todas as lojas.
 * Vercel Cron chama com "Authorization: Bearer <CRON_SECRET>".
 * Também pode ser chamado por qualquer agendador externo (cron-job.org etc.).
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const started = Date.now();
  const budget = 50 * 1000;
  const admin = createAdminClient();
  const { data: shops } = await admin
    .from("shops")
    .select("id, ads_status, last_sync_orders, last_sync_products, last_sync_ads")
    .eq("status", "connected")
    .order("last_sync_orders", { ascending: true, nullsFirst: true });

  const report: Record<string, unknown>[] = [];
  for (const s of shops ?? []) {
    if (Date.now() - started > budget) break;
    const r: Record<string, unknown> = { shop: s.id };
    r.orders = await runStep(s.id, "orders");
    r.escrow = await runStep(s.id, "escrow");
    const ago = (t: string | null) => (t ? Date.now() - new Date(t).getTime() : Infinity);
    if (s.ads_status !== "no_permission" && ago(s.last_sync_ads) > HOUR) r.ads = await runStep(s.id, "ads");
    if (ago(s.last_sync_products) > 24 * HOUR) r.products = await runStep(s.id, "products");
    report.push(r);
  }
  return NextResponse.json({ ok: true, shops: report.length, report });
}
