-- =====================================================================
-- MargemPro — schema do banco (Supabase / Postgres)
-- Rode inteiro no SQL Editor do Supabase. É idempotente: pode rodar de novo.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Conta do vendedor (1 por usuário do Supabase Auth)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  plan text not null default 'trial',           -- trial | pro | cancelado
  trial_ends_at timestamptz not null default (now() + interval '14 days'),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Lojas Shopee conectadas
-- ---------------------------------------------------------------------
create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  shopee_shop_id bigint not null unique,
  shop_name text,
  region text,
  logo_url text,
  status text not null default 'connected',     -- connected | expired | disconnected
  ads_status text not null default 'unknown',   -- unknown | ok | no_permission
  tax_rate numeric(6,4) not null default 0,     -- 0.06 = 6%
  packaging_cost numeric(12,2) not null default 0,
  auth_expires_at timestamptz,                  -- validade da autorização da loja (≈ 1 ano)
  last_sync_orders timestamptz,
  last_sync_escrow timestamptz,
  last_sync_products timestamptz,
  last_sync_ads timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);
create index if not exists shops_user_idx on public.shops(user_id);

-- Tokens ficam em tabela separada SEM política de leitura:
-- só o servidor (service role) acessa. O navegador nunca vê os tokens.
create table if not exists public.shop_tokens (
  shop_id uuid primary key references public.shops(id) on delete cascade,
  access_token text not null,
  refresh_token text not null,
  access_expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Produtos / SKUs (1 linha por variação; model_id = 0 quando não tem)
-- ---------------------------------------------------------------------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  item_id bigint not null,
  model_id bigint not null default 0,
  name text not null,
  model_name text,
  sku text,
  image_url text,
  price numeric(12,2),
  stock integer,
  item_status text,
  cost numeric(12,2),                    -- custo atual (null = sem custo)
  tax_rate numeric(6,4),                 -- alíquota própria (null = usa a da loja)
  updated_at timestamptz not null default now(),
  unique (shop_id, item_id, model_id)
);
create index if not exists products_shop_idx on public.products(shop_id);

-- Histórico de custo: pedido antigo mantém o custo da época
create table if not exists public.product_cost_history (
  id bigserial primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  item_id bigint not null,
  model_id bigint not null default 0,
  cost numeric(12,2) not null,
  valid_from timestamptz not null default now()
);
create index if not exists pch_lookup on public.product_cost_history(shop_id, item_id, model_id, valid_from desc);

-- ---------------------------------------------------------------------
-- Pedidos + repasse (escrow)
-- ---------------------------------------------------------------------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  order_sn text not null,
  status text not null,
  created_at timestamptz not null,
  updated_at timestamptz,
  gross numeric(12,2) not null default 0,         -- soma dos itens (preço com desconto do vendedor)
  -- Repasse (get_escrow_detail)
  escrow_synced boolean not null default false,
  escrow_final boolean not null default false,    -- true quando o pedido terminou e o valor não muda mais
  escrow_amount numeric(12,2),
  commission_fee numeric(12,2) not null default 0,
  service_fee numeric(12,2) not null default 0,
  transaction_fee numeric(12,2) not null default 0,
  shipping_seller numeric(12,2) not null default 0, -- frete pago pelo vendedor (positivo = custo)
  adjustments numeric(12,2) not null default 0,     -- tudo o mais (cupom do vendedor, moedas, reembolsos...) ; negativo = custo
  -- Custos calculados no momento da sincronização
  product_cost numeric(12,2),                     -- null quando algum item não tem custo
  packaging_cost numeric(12,2),                   -- preenchido pelo recálculo com a embalagem da loja
  tax_amount numeric(12,2),                       -- preenchido pelo recálculo com a alíquota vigente
  unique (shop_id, order_sn)
);
create index if not exists orders_shop_created on public.orders(shop_id, created_at desc);
create index if not exists orders_escrow_pending on public.orders(shop_id) where escrow_final = false;

create table if not exists public.order_items (
  id bigserial primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  shop_id uuid not null references public.shops(id) on delete cascade,
  item_id bigint not null,
  model_id bigint not null default 0,
  name text,
  model_name text,
  sku text,
  image_url text,
  quantity integer not null default 1,
  unit_price numeric(12,2) not null default 0,
  unit_cost numeric(12,2)                         -- custo da época (null = sem custo)
);
create index if not exists order_items_order on public.order_items(order_id);
create index if not exists order_items_sku on public.order_items(shop_id, item_id, model_id);

-- ---------------------------------------------------------------------
-- Shopee Ads
-- ---------------------------------------------------------------------
create table if not exists public.ads_daily (
  shop_id uuid not null references public.shops(id) on delete cascade,
  date date not null,
  expense numeric(12,2) not null default 0,
  impressions integer not null default 0,
  clicks integer not null default 0,
  broad_gmv numeric(12,2) not null default 0,
  broad_order integer not null default 0,
  direct_gmv numeric(12,2) not null default 0,
  direct_order integer not null default 0,
  primary key (shop_id, date)
);

create table if not exists public.ads_campaigns (
  shop_id uuid not null references public.shops(id) on delete cascade,
  campaign_id bigint not null,
  name text,
  ad_type text,                 -- auto | manual | ...
  placement text,               -- search | discovery | all
  status text,                  -- ongoing | paused | ended ...
  daily_budget numeric(12,2),
  item_ids bigint[] not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (shop_id, campaign_id)
);

create table if not exists public.ads_campaign_daily (
  shop_id uuid not null references public.shops(id) on delete cascade,
  campaign_id bigint not null,
  date date not null,
  expense numeric(12,2) not null default 0,
  impressions integer not null default 0,
  clicks integer not null default 0,
  broad_gmv numeric(12,2) not null default 0,
  broad_order integer not null default 0,
  direct_gmv numeric(12,2) not null default 0,
  direct_order integer not null default 0,
  primary key (shop_id, campaign_id, date)
);

-- ---------------------------------------------------------------------
-- Despesas fixas mensais (DRE)
-- ---------------------------------------------------------------------
create table if not exists public.fixed_expenses (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  month date not null,          -- sempre dia 1
  name text not null,
  amount numeric(12,2) not null,
  created_at timestamptz not null default now()
);
create index if not exists fixed_expenses_month on public.fixed_expenses(shop_id, month);

-- ---------------------------------------------------------------------
-- Recálculo de custo, embalagem e imposto dos pedidos
-- ---------------------------------------------------------------------
create or replace function public.recalc_orders(p_shop uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  -- custo da época para itens que ainda não têm custo
  update public.order_items oi
     set unit_cost = (
       select h.cost from public.product_cost_history h
        where h.shop_id = oi.shop_id and h.item_id = oi.item_id and h.model_id = oi.model_id
          and h.valid_from <= o.created_at
        order by h.valid_from desc limit 1)
    from public.orders o
   where o.id = oi.order_id and oi.shop_id = p_shop and oi.unit_cost is null;

  update public.orders o
     set product_cost = s.c
    from (select order_id,
                 case when bool_and(unit_cost is not null) then sum(unit_cost * quantity) end as c
            from public.order_items where shop_id = p_shop group by order_id) s
   where s.order_id = o.id and o.shop_id = p_shop
     and o.product_cost is distinct from s.c;

  -- embalagem e imposto: congelados no primeiro cálculo
  update public.orders o
     set packaging_cost = s.packaging_cost
    from public.shops s
   where s.id = p_shop and o.shop_id = p_shop and o.packaging_cost is null;

  update public.orders o
     set tax_amount = t.tax
    from (select oi.order_id,
                 sum(oi.unit_price * oi.quantity * coalesce(p.tax_rate, s.tax_rate)) as tax
            from public.order_items oi
            join public.shops s on s.id = oi.shop_id
            left join public.products p
              on p.shop_id = oi.shop_id and p.item_id = oi.item_id and p.model_id = oi.model_id
           where oi.shop_id = p_shop
           group by oi.order_id) t
   where t.order_id = o.id and o.shop_id = p_shop and o.tax_amount is null;
end $$;
revoke execute on function public.recalc_orders(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Row Level Security: cada vendedor só enxerga a própria loja
-- ---------------------------------------------------------------------
create or replace function public.is_my_shop(sid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.shops where id = sid and user_id = auth.uid());
$$;

alter table public.profiles enable row level security;
alter table public.shops enable row level security;
alter table public.shop_tokens enable row level security;
alter table public.products enable row level security;
alter table public.product_cost_history enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.ads_daily enable row level security;
alter table public.ads_campaigns enable row level security;
alter table public.ads_campaign_daily enable row level security;
alter table public.fixed_expenses enable row level security;

drop policy if exists "profile own" on public.profiles;
create policy "profile own" on public.profiles for select using (id = auth.uid());
drop policy if exists "profile update own" on public.profiles;
create policy "profile update own" on public.profiles for update using (id = auth.uid());

drop policy if exists "shops own" on public.shops;
create policy "shops own" on public.shops for select using (user_id = auth.uid());
drop policy if exists "shops update own" on public.shops;
create policy "shops update own" on public.shops for update using (user_id = auth.uid());

-- shop_tokens: nenhuma política = ninguém lê pelo navegador.

do $$
declare t text;
begin
  foreach t in array array['products','product_cost_history','orders','order_items',
                           'ads_daily','ads_campaigns','ads_campaign_daily','fixed_expenses']
  loop
    execute format('drop policy if exists "read own" on public.%I', t);
    execute format('create policy "read own" on public.%I for select using (public.is_my_shop(shop_id))', t);
  end loop;
end $$;

-- Escritas que o usuário faz direto (custos e despesas) passam por server actions
-- com checagem de dono + service role; por isso não há políticas de insert/update aqui.
