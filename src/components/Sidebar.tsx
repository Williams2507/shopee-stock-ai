"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/Logo";

const NAV = [
  {
    href: "/painel",
    label: "Visão geral",
    icon: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </>
    ),
  },
  { href: "/painel/ads", label: "Shopee Ads", icon: (<><path d="M3 11l14-6v14L3 13z" /><path d="M7 13v5h3" /></>) },
  { href: "/painel/custos", label: "Custos por SKU", icon: (<><path d="M20 12l-8 8-9-9V3h8z" /><circle cx="7.5" cy="7.5" r="1.5" /></>) },
  { href: "/painel/dre", label: "Resultado (DRE)", icon: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /> },
  {
    href: "/painel/conexao",
    label: "Conexão Shopee",
    icon: (
      <>
        <path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1" />
        <path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1" />
      </>
    ),
  },
];

export function Sidebar({
  shopName,
  status,
  syncedAgo,
  shops,
  activeShopId,
  trialInfo,
  userEmail,
  onSwitchShop,
  onSignOut,
}: {
  shopName: string | null;
  status: "connected" | "expired" | "none";
  syncedAgo: string;
  shops: { id: string; name: string }[];
  activeShopId: string | null;
  trialInfo: string | null;
  userEmail: string;
  onSwitchShop: (form: FormData) => void;
  onSignOut: () => void;
}) {
  const path = usePathname();
  return (
    <nav className="no-print flex w-full flex-col gap-1 border-b border-line bg-white px-4 py-5 md:sticky md:top-0 md:h-screen md:w-[240px] md:shrink-0 md:border-b-0 md:border-r md:py-6">
      <div className="px-3 pb-4 md:pb-5">
        <Logo href="/painel" />
      </div>
      <div className="flex flex-wrap gap-1 md:flex-col">
        {NAV.map((n) => {
          const active = n.href === "/painel" ? path === "/painel" : path.startsWith(n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              className={`flex items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-sm no-underline ${
                active ? "bg-brand-soft font-semibold text-brand-dark" : "font-medium text-ink-2 hover:bg-paper-2"
              }`}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                {n.icon}
              </svg>
              {n.label}
            </Link>
          );
        })}
      </div>

      <div className="mt-4 flex flex-col gap-2 md:mt-auto">
        {trialInfo ? <div className="rounded-xl bg-warn-bg px-3 py-2 text-xs text-warn-text">{trialInfo}</div> : null}

        {shops.length > 1 ? (
          <form action={onSwitchShop}>
            <label className="sr-only" htmlFor="shop-switch">Loja</label>
            <select
              id="shop-switch"
              name="shopId"
              defaultValue={activeShopId ?? undefined}
              onChange={(e) => e.currentTarget.form?.requestSubmit()}
              className="input w-full"
            >
              {shops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </form>
        ) : null}

        <div className="rounded-xl bg-paper px-3 py-3.5 text-xs leading-relaxed text-ink-3">
          {status === "connected" ? (
            <div className="flex items-center gap-1.5 font-semibold text-ok">
              <span className="h-2 w-2 rounded-full bg-ok-dot" />
              Shopee conectada
            </div>
          ) : status === "expired" ? (
            <div className="flex items-center gap-1.5 font-semibold text-brand-dark">
              <span className="h-2 w-2 rounded-full bg-brand" />
              Reconecte a Shopee
            </div>
          ) : (
            <div className="flex items-center gap-1.5 font-semibold text-warn">
              <span className="h-2 w-2 rounded-full bg-warn" />
              Loja não conectada
            </div>
          )}
          {shopName ? `${shopName} · sincronizado ${syncedAgo}` : "Conecte em Conexão Shopee"}
        </div>

        <div className="flex items-center justify-between gap-2 px-1 text-xs text-ink-3">
          <span className="truncate" title={userEmail}>{userEmail}</span>
          <form action={onSignOut}>
            <button className="font-semibold text-ink-2 hover:text-ink" type="submit">Sair</button>
          </form>
        </div>
      </div>
    </nav>
  );
}
