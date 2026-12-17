import type { ReactNode } from "react";
import { Sidebar } from "@/components/Sidebar";
import { getContext } from "@/lib/shop";
import { timeAgo } from "@/lib/format";
import { signOut } from "@/app/auth/actions";
import { switchShop } from "./actions";

export const dynamic = "force-dynamic";

export default async function PainelLayout({ children }: { children: ReactNode }) {
  const { user, shop, shops, profile } = await getContext();

  let trialInfo: string | null = null;
  if (profile?.plan === "trial" && profile.trial_ends_at) {
    const days = Math.ceil((new Date(profile.trial_ends_at).getTime() - Date.now()) / 86400000);
    trialInfo = days > 0 ? `Teste grátis: ${days} ${days === 1 ? "dia restante" : "dias restantes"}` : "Seu teste terminou";
  }

  const last = shop ? [shop.last_sync_orders, shop.last_sync_escrow].filter(Boolean).sort().pop() ?? null : null;

  return (
    <div className="flex min-h-screen flex-col bg-paper md:flex-row">
      <Sidebar
        shopName={shop?.shop_name ?? null}
        status={shop ? (shop.status === "connected" ? "connected" : "expired") : "none"}
        syncedAgo={timeAgo(last)}
        shops={shops.map((s) => ({ id: s.id, name: s.shop_name ?? `Loja ${s.shopee_shop_id}` }))}
        activeShopId={shop?.id ?? null}
        trialInfo={trialInfo}
        userEmail={user.email ?? ""}
        onSwitchShop={switchShop}
        onSignOut={signOut}
      />
      <main className="flex min-w-0 flex-1 flex-col gap-5 px-5 pb-12 pt-7 md:px-8">{children}</main>
    </div>
  );
}
