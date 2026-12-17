/* eslint-disable @next/next/no-img-element */
import { getContext } from "@/lib/shop";
import { Notice } from "@/components/Card";
import { hhmm, timeAgo } from "@/lib/format";
import { SyncPanel } from "./SyncPanel";
import { SeedButton } from "./SeedButton";
import { isSandbox } from "@/lib/shopee/client";
import { disconnectShop } from "./actions";

export const metadata = { title: "Conexão Shopee" };

const REGION: Record<string, string> = { BR: "Brasil (BR)", MX: "México", CO: "Colômbia", CL: "Chile", SG: "Singapura" };

export default async function ConnectionPage({ searchParams }: { searchParams: { erro?: string; conectado?: string } }) {
  const { shop, shops } = await getContext();
  const missingEnv = !process.env.SHOPEE_PARTNER_ID || !process.env.SHOPEE_PARTNER_KEY;

  const syncRows = shop
    ? [
        { name: "Pedidos", use: "Faturamento, vendas por hora, cancelamentos e devoluções", freq: "a cada 15 min + push", last: shop.last_sync_orders },
        { name: "Repasses (escrow)", use: "Comissão, taxa de serviço, frete e ajustes reais de cada pedido", freq: "a cada 15 min", last: shop.last_sync_escrow },
        { name: "Produtos e SKUs", use: "Lista com fotos para cadastrar custo e imposto", freq: "1 vez por dia", last: shop.last_sync_products },
        {
          name: "Anúncios (Ads)",
          use: "Gasto, cliques, vendas atribuídas e ROAS por campanha e produto",
          freq: "a cada 1 h",
          last: shop.last_sync_ads,
          warn: shop.ads_status === "no_permission",
        },
      ]
    : [];

  return (
    <>
      <div>
        <div className="text-[13px] text-ink-3">Shopee Open Platform · API v2</div>
        <h1 className="mt-1 font-display text-[30px] font-bold">Conexão Shopee</h1>
      </div>

      {searchParams.erro ? <Notice tone="bad">{searchParams.erro}</Notice> : null}
      {searchParams.conectado ? <Notice tone="ok">Loja conectada! Estamos importando seus dados — pode levar alguns minutos na primeira vez.</Notice> : null}
      {missingEnv ? (
        <Notice>
          Configure <code>SHOPEE_PARTNER_ID</code> e <code>SHOPEE_PARTNER_KEY</code> nas variáveis de ambiente para habilitar a conexão.
        </Notice>
      ) : null}
      {shop?.last_error && !searchParams.conectado ? <Notice tone="bad">Último erro de sincronização: {shop.last_error}</Notice> : null}

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-3.5 rounded-2xl border border-line bg-white p-[22px]">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[17px] font-semibold">Loja</h2>
            {shop ? (
              shop.status === "connected" ? (
                <span className="rounded-full bg-ok-bg px-2.5 py-1 text-xs font-semibold text-ok-dark">Conectada</span>
              ) : (
                <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-deep">Autorização expirada</span>
              )
            ) : (
              <span className="rounded-full bg-warn-bg px-2.5 py-1 text-xs font-semibold text-warn-text">Não conectada</span>
            )}
          </div>

          {shop ? (
            <>
              <div className="flex items-center gap-3">
                {shop.logo_url ? <img src={shop.logo_url} alt="" className="h-12 w-12 rounded-full border border-line object-cover" referrerPolicy="no-referrer" /> : null}
                <div className="grid flex-1 grid-cols-2 gap-2.5 text-[13px]">
                  <div>
                    <div className="text-xs text-ink-3">Loja</div>
                    <b>{shop.shop_name ?? "—"}</b>
                  </div>
                  <div>
                    <div className="text-xs text-ink-3">Shop ID</div>
                    <b>{shop.shopee_shop_id}</b>
                  </div>
                  <div>
                    <div className="text-xs text-ink-3">Região</div>
                    <b>{REGION[shop.region ?? ""] ?? shop.region ?? "—"}</b>
                  </div>
                  <div>
                    <div className="text-xs text-ink-3">Autorização válida até</div>
                    <b>{shop.auth_expires_at ? new Date(shop.auth_expires_at).toLocaleDateString("pt-BR") : "—"}</b>
                  </div>
                </div>
              </div>
              <p className="text-[13px] leading-relaxed text-ink-3">
                O acesso é renovado automaticamente a cada 4 horas. A autorização da loja vale por tempo limitado definido pela Shopee; reautorize antes
                da data acima.
              </p>
              <div className="flex flex-wrap gap-2">
                <a href="/api/shopee/connect" className="btn-light">Reautorizar</a>
                <a href="/api/shopee/connect" className="btn-light">Conectar outra loja</a>
                <form action={disconnectShop}>
                  <input type="hidden" name="shopId" value={shop.id} />
                  <button type="submit" className="btn-light text-brand-dark">Desconectar</button>
                </form>
              </div>
            </>
          ) : (
            <>
              <p className="text-[13px] leading-relaxed text-ink-2">
                Autorize o acesso à sua loja pela tela oficial da Shopee. Não pedimos sua senha.
              </p>
              <ol className="list-decimal pl-5 text-[13px] leading-7 text-ink-2">
                <li>Clique em <b>Conectar Shopee</b> e entre com a conta da loja.</li>
                <li>Na tela da Shopee, confirme o acesso.</li>
                <li>Você volta para cá e a primeira sincronização começa.</li>
              </ol>
              <a href="/api/shopee/connect" className="btn-brand self-start px-5 py-3 text-sm">Conectar Shopee</a>
            </>
          )}
        </div>

        <div
          className={`flex flex-col gap-3.5 rounded-2xl bg-white p-[22px] ${
            shop && shop.ads_status !== "ok" ? "border-2 border-brand" : "border border-line"
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[17px] font-semibold">Shopee Ads</h2>
            {shop?.ads_status === "ok" ? (
              <span className="rounded-full bg-ok-bg px-2.5 py-1 text-xs font-semibold text-ok-dark">Liberado</span>
            ) : shop?.ads_status === "no_permission" ? (
              <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-deep">Sem permissão</span>
            ) : (
              <span className="rounded-full bg-warn-bg px-2.5 py-1 text-xs font-semibold text-warn-text">Aguardando</span>
            )}
          </div>
          {shop?.ads_status === "ok" ? (
            <p className="text-[13px] leading-relaxed text-ink-2">
              Gasto, vendas atribuídas e ROAS por campanha sincronizados {timeAgo(shop.last_sync_ads)}.
            </p>
          ) : (
            <>
              <p className="text-[13px] leading-relaxed text-ink-2">
                Os dados de anúncios usam a mesma autorização da loja, desde que o app tenha a permissão de Ads aprovada pela Shopee.
              </p>
              <ol className="list-decimal pl-5 text-[13px] leading-7 text-ink-2">
                <li>Conecte a loja (ao lado).</li>
                <li>Se aparecer “Sem permissão”, clique em <b>Autorizar Ads</b> e confirme o acesso aos anúncios na tela da Shopee.</li>
                <li>Depois clique em <b>Sincronizar agora</b>.</li>
              </ol>
              {shop ? <a href="/api/shopee/connect" className="btn-brand self-start px-5 py-3 text-sm">Autorizar Ads</a> : null}
            </>
          )}
        </div>
      </section>

      {shop ? (
        <section className="rounded-2xl border border-line bg-white p-5">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
            <h2 className="text-base font-semibold">O que é sincronizado</h2>
            <SyncPanel shopId={shop.id} autoFull={Boolean(searchParams.conectado)} />
          </div>
          <div className="overflow-x-auto">
            <table className="tbl min-w-[720px]">
              <thead>
                <tr>
                  <th className="w-[22%]">Dado</th>
                  <th className="w-[40%]">Para que serve no painel</th>
                  <th>Frequência</th>
                  <th>Última vez</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {syncRows.map((r) => (
                  <tr key={r.name}>
                    <td className="font-semibold">{r.name}</td>
                    <td>{r.use}</td>
                    <td>{r.freq}</td>
                    <td title={r.last ?? ""}>{r.last ? `${hhmm(r.last)} · ${timeAgo(r.last)}` : "—"}</td>
                    <td>
                      {"warn" in r && r.warn ? (
                        <span className="font-semibold text-brand-dark">Sem permissão</span>
                      ) : r.last ? (
                        <span className="font-semibold text-ok">OK</span>
                      ) : (
                        <span className="font-semibold text-warn">Aguardando</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {shop && isSandbox() ? <SeedButton shopId={shop.id} /> : null}

      {shops.length > 1 ? <p className="text-xs text-ink-3">{shops.length} lojas conectadas nesta conta. Troque a loja ativa no menu lateral.</p> : null}
    </>
  );
}
