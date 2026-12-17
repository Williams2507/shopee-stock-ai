import { NextResponse } from "next/server";
import { assertOwnShop } from "@/lib/shop";
import { runStep, type SyncStep } from "@/lib/shopee/sync";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const STEPS: SyncStep[] = ["shop", "products", "orders", "escrow", "ads"];

/** Sincronização manual, um passo por chamada (o navegador chama em sequência). */
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const shopId = String(body.shopId || "");
  const step = body.step as SyncStep;
  if (!shopId || !STEPS.includes(step)) {
    return NextResponse.json({ ok: false, error: "Parâmetros inválidos" }, { status: 400 });
  }
  const user = await assertOwnShop(shopId);
  if (!user) return NextResponse.json({ ok: false, error: "Sem acesso a esta loja" }, { status: 403 });

  const result = await runStep(shopId, step, { full: Boolean(body.full) });
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}
