# MargemPro — painel de lucro para vendedores Shopee

Next.js 14 (App Router) + Supabase + Tailwind. Multi-loja: cada vendedor cria conta, autoriza a própria loja na Shopee (OAuth oficial) e o painel puxa produtos com fotos, pedidos, repasses (comissão/taxas reais) e Shopee Ads.

## Telas

| Rota | O que faz |
|---|---|
| `/` | Página de vendas (landing) |
| `/cadastro`, `/login`, `/recuperar` | Conta do vendedor (Supabase Auth), teste de 14 dias |
| `/painel` | Visão geral: lucro após Ads, faturamento, TACOS, ROAS, lucro por hora/dia, mais lucrativos, pedidos com foto, exportar CSV |
| `/painel/ads` | KPIs de Ads, gasto × lucro por dia, ROAS de equilíbrio por SKU, campanhas com sugestão |
| `/painel/custos` | SKUs com foto, custo e imposto editáveis, importação de planilha, margem e ROAS mínimo ao vivo |
| `/painel/dre` | DRE do mês x mês anterior, despesas fixas, "para onde vai cada R$ 100", PDF |
| `/painel/conexao` | Conectar/reautorizar/desconectar loja, status de Ads, sincronização manual |

## Passo a passo para colocar no ar

### 1. Supabase
1. Crie um projeto em supabase.com.
2. **SQL Editor** → cole e rode `supabase/schema.sql` inteiro.
3. **Authentication → URL Configuration**: Site URL = seu domínio; adicione `https://SEU_DOMINIO/auth/callback` (e `http://localhost:3000/auth/callback`) em Redirect URLs.
4. Copie URL, `anon key` e `service_role key` (Project Settings → API).

### 2. Shopee Open Platform (open.shopee.com)
1. No app, pegue **Partner ID** e **Partner Key** (live e test são diferentes).
2. Em **Redirect URL Domain** coloque o domínio do painel (ex.: `seudominio.com.br`). Para testar local, use um túnel (ngrok) ou o domínio de preview.
3. Permissões necessárias do app: **Shop, Product, Order, Payment, Ads**. Sem a permissão Ads aprovada, a tela de Ads mostra "Sem permissão".
4. **Push Mechanism** (opcional, deixa pedidos em tempo real): URL `https://SEU_DOMINIO/api/shopee/webhook`, evento *order status*.
5. Host da API (`SHOPEE_HOST`):
   - Brasil (live): `https://openplatform.shopee.com.br`
   - Global (live): `https://partner.shopeemobile.com`
   - Sandbox: `https://partner.test-stable.shopeemobile.com` (com as chaves de teste e uma loja de teste)

### 3. Rodar local
```bash
cp .env.example .env.local   # preencha as variáveis
npm install
npm run dev                  # http://localhost:3000
```

### 4. Deploy na Vercel
1. Suba o projeto para o GitHub e importe na Vercel.
2. Cadastre as mesmas variáveis de `.env.example` (com `NEXT_PUBLIC_APP_URL` = domínio final).
3. O `vercel.json` agenda `/api/cron/sync` a cada 15 min. **No plano Hobby a Vercel só permite cron diário** — nesse caso use o cron-job.org chamando `GET https://SEU_DOMINIO/api/cron/sync` com o header `Authorization: Bearer SEU_CRON_SECRET`.

## Como os números são calculados

- **Venda (bruto)** = soma de `model_discounted_price × quantidade` dos itens do pedido.
- **Comissão + taxas** = `commission_fee + service_fee + seller_transaction_fee` do `get_escrow_detail`. Enquanto o repasse não sai, usa a taxa média real da loja (60 dias) e marca "taxa estimada".
- **Frete do vendedor** = `-final_shipping_fee` (quando negativo) + `reverse_shipping_fee`.
- **Ajustes** = `escrow_amount − (bruto − taxas − frete)` → cupons do vendedor, moedas, reembolsos parciais etc. Assim o lucro sempre bate com o repasse.
- **Custo** = custo do SKU vigente na data do pedido (`product_cost_history`). O primeiro custo cadastrado vale para todo o histórico; mudanças valem dali em diante.
- **Imposto** = venda × alíquota do SKU (ou padrão da loja). Mudar a alíquota recalcula só o mês aberto.
- **Lucro antes de Ads** = bruto − taxas − frete + ajustes − custo − embalagem − imposto.
- **ROAS de equilíbrio** = 1 ÷ margem antes de Ads.
- **Lucro da campanha** = vendas atribuídas (broad GMV) × margem dos produtos da campanha − gasto.

## Sincronização

- Conectou a loja → sincronização completa automática (produtos, pedidos desde o início do mês anterior, repasses em lotes, 60 dias de Ads).
- Cron (15 min): pedidos alterados, repasses pendentes, Ads de hora em hora, produtos 1×/dia.
- Push da Shopee: atualiza o pedido na hora.
- Tokens: `access_token` (4 h) é renovado sozinho com o `refresh_token`; tokens ficam numa tabela sem acesso pelo navegador.

## Pendências para vender

- [ ] Cobrança da assinatura (estrutura `profiles.plan` / `trial_ends_at` pronta; falta plugar gateway e bloquear acesso quando o teste acabar).
- [ ] Revisar Termos e Privacidade com advogado (modelos em `/termos` e `/privacidade`).
- [ ] Contas "merchant" (principal com várias lojas) ainda não suportadas no OAuth.
- [ ] Validar nomes de campos dos endpoints de Ads na sua conta (a Shopee muda a API de Ads com frequência; o parser em `src/lib/shopee/sync.ts → syncAds` é tolerante, mas confira com a loja real).

## Estrutura

```
src/lib/shopee/client.ts   assinatura HMAC, OAuth, renovação de token, push
src/lib/shopee/sync.ts     produtos+fotos, pedidos, repasse, Ads
src/lib/metrics.ts         cálculo de lucro, resumo, margem por SKU
src/app/api/...            connect, callback, webhook, sync manual, cron, export CSV
src/app/painel/...         as 5 telas
supabase/schema.sql        tabelas, RLS e função de recálculo
```
"# shopee_ziem" 
