import { NextResponse } from "next/server";
import { assertOwnShop } from "@/lib/shop";
import { ShopeeShopClient, ShopeeError, isSandbox } from "@/lib/shopee/client";
import { loadShopRef, runStep } from "@/lib/shopee/sync";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * SÓ NO SANDBOX: cria produtos de teste na loja via API
 * (o Seller Center do sandbox BR não aceita upload de imagem).
 */
const SEED = [
  { slug: "selim", name: "Selim Gel 2 Molas Teste", price: 40.49, weight: 0.6 },
  { slug: "manopla", name: "Manopla Bike 165mm Teste", price: 14.79, weight: 0.2 },
  { slug: "camara", name: "Kit 2 Câmara de Ar Aro 29 Teste", price: 35.9, weight: 0.4 },
  { slug: "capa", name: "Capa de Raio Colorida Teste", price: 14.89, weight: 0.1 },
];

const DESCRIPTION =
  "Produto criado automaticamente para testar a integração do MargemPro com a Shopee no ambiente sandbox. " +
  "Não é um produto real e não deve ser vendido. Item de teste com descrição longa o suficiente para passar na validação.";

export async function POST(request: Request) {
  if (!isSandbox()) return NextResponse.json({ ok: false, error: "Disponível só com SHOPEE_HOST de sandbox." }, { status: 403 });

  const { shopId } = await request.json().catch(() => ({}));
  if (!shopId || !(await assertOwnShop(String(shopId)))) {
    return NextResponse.json({ ok: false, error: "Sem acesso a esta loja" }, { status: 403 });
  }

  const log: string[] = [];
  const step = (s: string) => log.push(s);
  const err = (e: unknown) => (e instanceof ShopeeError ? `${e.code} — ${e.message}` : (e as Error).message);

  const shop = await loadShopRef(String(shopId));
  const api = new ShopeeShopClient(shop);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;

  // 1) categoria folha
  let categoryId = 0;
  try {
    const r = await api.get("/api/v2/product/get_category", { language: "pt-br" });
    const leaves: any[] = (r.response?.category_list ?? []).filter((c: any) => !c.has_children);
    const pick =
      leaves.find((c) => /bicicleta|ciclismo|bike/i.test(`${c.display_category_name} ${c.original_category_name}`)) ??
      leaves.find((c) => /acess/i.test(`${c.display_category_name}`)) ??
      leaves[0];
    categoryId = Number(pick?.category_id || 0);
    step(`Categoria: ${pick?.display_category_name ?? "?"} (${categoryId}) de ${leaves.length} disponíveis`);
  } catch (e) {
    step(`Erro ao buscar categorias: ${err(e)}`);
  }
  if (!categoryId) return NextResponse.json({ ok: false, log }, { status: 502 });

  // 2) frete habilitado
  let logistic: { logistic_id: number; enabled: boolean }[] = [];
  try {
    const r = await api.get("/api/v2/logistics/get_channel_list");
    const list: any[] = r.response?.logistics_channel_list ?? [];
    const enabled = list.filter((c) => c.enabled);
    const chosen = enabled.length ? enabled : list.slice(0, 1);
    logistic = chosen.map((c) => ({ logistic_id: Number(c.logistics_channel_id), enabled: true }));
    step(`Frete: ${chosen.map((c) => c.logistics_channel_name).join(", ") || "nenhum canal"} (${enabled.length} habilitado(s) de ${list.length})`);
  } catch (e) {
    step(`Erro ao buscar fretes: ${err(e)}`);
  }

  // 3) atributos obrigatórios da categoria (preenche com o primeiro valor possível)
  let attributes: any[] = [];
  try {
    const r = await api.get("/api/v2/product/get_attributes", { category_id: categoryId, language: "pt-br" });
    const list: any[] = r.response?.attribute_list ?? [];
    attributes = list
      .filter((a) => a.is_mandatory)
      .map((a) => {
        const first = a.attribute_value_list?.[0];
        return {
          attribute_id: a.attribute_id,
          attribute_value_list: [first ? { value_id: first.value_id } : { value_id: 0, original_value_name: "Teste" }],
        };
      });
    if (attributes.length) step(`Atributos obrigatórios preenchidos: ${attributes.length}`);
  } catch {
    /* algumas categorias/ambientes não expõem; segue sem */
  }

  // 4) imagens + produtos
  let created = 0;
  for (const p of SEED) {
    try {
      const img = await fetch(`${appUrl}/seed/${p.slug}.jpg`);
      if (!img.ok) throw new Error(`imagem ${p.slug}.jpg não encontrada (${img.status})`);
      const form = new FormData();
      form.append("image", new Blob([await img.arrayBuffer()], { type: "image/jpeg" }), `${p.slug}.jpg`);
      const up = await api.upload("/api/v2/media_space/upload_image", form);
      const info = up.response?.image_info ?? up.response?.image_info_list?.[0]?.image_info;
      const imageId = info?.image_id;
      if (!imageId) throw new Error(`upload sem image_id: ${JSON.stringify(up.response).slice(0, 160)}`);

      const body: Record<string, unknown> = {
        item_name: p.name,
        description: DESCRIPTION,
        original_price: p.price,
        seller_stock: [{ stock: 50 }],
        weight: p.weight,
        dimension: { package_length: 20, package_width: 15, package_height: 10 },
        category_id: categoryId,
        image: { image_id_list: [imageId] },
        brand: { brand_id: 0, original_brand_name: "NoBrand" },
        item_status: "NORMAL",
        condition: "NEW",
        item_sku: `TESTE-${p.slug.toUpperCase()}`,
      };
      if (logistic.length) body.logistic_info = logistic;
      if (attributes.length) body.attribute_list = attributes;

      const r = await api.post("/api/v2/product/add_item", body as any);
      step(`✓ ${p.name} criado (item ${r.response?.item_id})`);
      created++;
    } catch (e) {
      step(`✗ ${p.name}: ${err(e)}`);
    }
  }

  if (created) {
    const s = await runStep(shop.id, "products");
    step(s.ok ? `Sincronizado: ${(s as any).products} SKUs no painel` : `Erro ao sincronizar: ${(s as any).error}`);
  }
  return NextResponse.json({ ok: created > 0, created, log });
}
