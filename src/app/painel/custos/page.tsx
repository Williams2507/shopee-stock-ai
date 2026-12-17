import { getContext } from "@/lib/shop";
import { NoShop } from "@/components/NoShop";
import { skuMetrics } from "@/lib/metrics";
import { CostsEditor } from "./CostsEditor";

export const metadata = { title: "Custos por SKU" };

export default async function CostsPage({ searchParams }: { searchParams: { f?: string } }) {
  const { supabase, shop } = await getContext();
  if (!shop) return <NoShop title="Custos por SKU" />;
  const skus = await skuMetrics(supabase, shop);

  return (
    <CostsEditor
      shopId={shop.id}
      initialTax={shop.tax_rate}
      initialPackaging={shop.packaging_cost}
      initialFilter={searchParams.f === "sem-custo" ? "nocost" : "all"}
      skus={skus.map((s) => ({
        key: `${s.item_id}:${s.model_id}`,
        item_id: s.item_id,
        model_id: s.model_id,
        name: s.name,
        model_name: s.model_name,
        sku: s.sku,
        image_url: s.image_url,
        price: s.price,
        stock: s.stock,
        active: s.item_status === "NORMAL",
        cost: s.cost,
        tax_rate: s.tax_rate,
        feeRate: s.feeRate,
        inAds: s.inAds,
      }))}
    />
  );
}
