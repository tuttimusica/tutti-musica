-- DRAFT ONLY. TUTTI STORE PRODUCTION DATA MODEL.
-- DO NOT RUN AUTOMATICALLY. Requires security review, verified backup, and explicit release approval.
-- The source project has NO loja tables as of 2026-12-04. Prices, stock and garments must be configured explicitly.
-- This script belongs under docs/ (not supabase/migrations) to prevent accidental deployment.


-- Tutti Store: PRODUCTION REVIEW REQUIRED. No financial operations or production writes.
create table if not exists public.loja_categorias (
 id bigint generated always as identity primary key,
 nome text not null unique,
 ativo boolean not null default true,
 created_at timestamptz not null default now()
);
create table if not exists public.produtos_loja (
 id bigint generated always as identity primary key,
 nome text not null check(length(trim(nome)) between 2 and 180),
 descricao text not null default '',
 preco numeric(12,2) not null check(preco > 0),
 preco_original numeric(12,2) check(preco_original is null or preco_original > 0),
 categoria text not null default 'Camisa',
 badge text,
 em_estoque boolean not null default false,
 publicado boolean not null default false,
 ordem integer not null default 0,
 imagens text[] not null default '{}',
 imagem_principal text,
 imagem_url text,
 tipo_produto text not null default 'fisico' check(tipo_produto in ('fisico')),
 peso_gramas integer check(peso_gramas between 1 and 30000),
 comprimento_cm numeric(8,2) check(comprimento_cm > 0),
 largura_cm numeric(8,2) check(largura_cm > 0),
 altura_cm numeric(8,2) check(altura_cm > 0),
 producao_modo text not null default 'ambos' check(producao_modo in ('pronta_entrega','sob_encomenda','ambos')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.loja_variantes (
 id bigint generated always as identity primary key,
 produto_id bigint not null references public.produtos_loja(id) on delete restrict,
 sku text not null unique check(length(trim(sku)) between 3 and 80),
 cor text not null,
 tamanho text not null,
 preco numeric(12,2) check(preco is null or preco > 0),
 estoque_disponivel integer not null default 0 check(estoque_disponivel >= 0),
 estoque_reservado integer not null default 0 check(estoque_reservado >= 0),
 permite_encomenda boolean not null default false,
 ativo boolean not null default true,
 created_at timestamptz not null default now(),
 unique(produto_id,cor,tamanho)
);
create table if not exists public.loja_imagens (
 id bigint generated always as identity primary key,
 produto_id bigint not null references public.produtos_loja(id) on delete cascade,
 variante_id bigint references public.loja_variantes(id) on delete set null,
 storage_path text not null,
 posicao integer not null default 0,
 created_at timestamptz not null default now()
);
create table if not exists public.loja_enderecos (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 destinatario text not null,
 telefone text not null,
 cep char(8) not null check(cep ~ '^[0-9]{8}$'),
 logradouro text not null,
 numero text not null,
 complemento text,
 bairro text not null,
 cidade text not null,
 uf char(2) not null,
 created_at timestamptz not null default now()
);
create table if not exists public.loja_cotacoes_frete (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 cep_origem char(8) not null default '26115490',
 cep_destino char(8) not null,
 provedor text not null default 'melhor_envio',
 servico_codigo text not null,
 servico_nome text not null,
 valor numeric(12,2) not null check(valor >= 0),
 prazo_dias integer check(prazo_dias >= 0),
 peso_gramas integer not null check(peso_gramas > 0),
 expires_at timestamptz not null,
 raw_response jsonb,
 created_at timestamptz not null default now()
);
create table if not exists public.loja_pedidos (
 id uuid primary key default gen_random_uuid(),
 numero bigint generated always as identity unique,
 user_id uuid not null references auth.users(id) on delete restrict,
 status text not null default 'aguardando_pagamento' check(status in ('aguardando_pagamento','pago','em_preparacao','em_producao','enviado','entregue','cancelado','reembolsado')),
 subtotal numeric(12,2) not null check(subtotal >= 0),
 desconto numeric(12,2) not null default 0 check(desconto >= 0),
 frete numeric(12,2) not null default 0 check(frete >= 0),
 total numeric(12,2) not null check(total >= 0),
 endereco_snapshot jsonb not null,
 frete_snapshot jsonb not null,
 stripe_checkout_session_id text unique,
 stripe_payment_intent_id text unique,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(total = subtotal - desconto + frete)
);
create table if not exists public.loja_pedido_itens (
 id uuid primary key default gen_random_uuid(),
 pedido_id uuid not null references public.loja_pedidos(id) on delete restrict,
 variante_id bigint not null references public.loja_variantes(id) on delete restrict,
 sku_snapshot text not null,
 nome_snapshot text not null,
 cor_snapshot text not null,
 tamanho_snapshot text not null,
 quantidade integer not null check(quantidade between 1 and 100),
 preco_unitario numeric(12,2) not null check(preco_unitario > 0),
 created_at timestamptz not null default now()
);
create table if not exists public.loja_estoque_movimentos (
 id uuid primary key default gen_random_uuid(),
 variante_id bigint not null references public.loja_variantes(id) on delete restrict,
 pedido_id uuid references public.loja_pedidos(id) on delete restrict,
 tipo text not null check(tipo in ('entrada','reserva','liberacao','venda','devolucao','ajuste')),
 quantidade integer not null check(quantidade > 0),
 motivo text,
 created_at timestamptz not null default now()
);
create table if not exists public.loja_envios (
 id uuid primary key default gen_random_uuid(),
 pedido_id uuid not null unique references public.loja_pedidos(id) on delete restrict,
 transportadora text,
 modalidade text,
 status text not null default 'pendente' check(status in ('pendente','etiqueta_gerada','postado','em_transito','entregue','falha','devolvido')),
 rastreio text,
 etiqueta_ref text,
 posted_at timestamptz,
 delivered_at timestamptz,
 created_at timestamptz not null default now()
);
create table if not exists public.loja_eventos_pagamento (
 id text primary key,
 pedido_id uuid references public.loja_pedidos(id) on delete restrict,
 tipo text not null,
 processed_at timestamptz not null default now()
);
create table if not exists public.loja_promocoes (
 id bigint generated always as identity primary key,
 nome text not null,
 min_quantidade integer not null default 4 check(min_quantidade >= 1),
 desconto_percentual numeric(5,2) not null check(desconto_percentual between 0 and 100),
 ativo boolean not null default false,
 created_at timestamptz not null default now()
);
create table if not exists public.loja_trocas_devolucoes (
 id uuid primary key default gen_random_uuid(),
 pedido_id uuid not null references public.loja_pedidos(id) on delete restrict,
 user_id uuid not null references auth.users(id) on delete restrict,
 motivo text not null,
 descricao text not null default '',
 status text not null default 'solicitado' check(status in ('solicitado','em_analise','aprovado','rejeitado','concluido')),
 created_at timestamptz not null default now()
);
create index if not exists loja_variantes_produto_idx on public.loja_variantes(produto_id);
create index if not exists loja_enderecos_user_idx on public.loja_enderecos(user_id);
create index if not exists loja_cotacoes_user_idx on public.loja_cotacoes_frete(user_id,expires_at);
create index if not exists loja_pedidos_user_idx on public.loja_pedidos(user_id,created_at desc);
create index if not exists loja_pedidos_status_idx on public.loja_pedidos(status);
create index if not exists loja_pedido_itens_pedido_idx on public.loja_pedido_itens(pedido_id);
create index if not exists loja_estoque_movimentos_variante_idx on public.loja_estoque_movimentos(variante_id);
create index if not exists loja_trocas_user_idx on public.loja_trocas_devolucoes(user_id);
insert into public.loja_categorias(nome) values ('Camisa'),('Instrumentos'),('Acessórios'),('Livros'),('Vestuário') on conflict(nome) do nothing;
insert into public.loja_promocoes(nome,min_quantidade,desconto_percentual,ativo)
select 'Camisas: 10% a partir de quatro unidades',4,10,false
where not exists(select 1 from public.loja_promocoes where nome='Camisas: 10% a partir de quatro unidades');
do $$
declare n text;
begin
 foreach n in array array['loja_categorias','produtos_loja','loja_variantes','loja_imagens','loja_enderecos','loja_cotacoes_frete','loja_pedidos','loja_pedido_itens','loja_estoque_movimentos','loja_envios','loja_eventos_pagamento','loja_promocoes','loja_trocas_devolucoes']
 loop execute format('alter table public.%I enable row level security',n); end loop;
end $$;
-- Only the published catalogue is available anonymously.
create policy loja_catalogo_categorias_publicas on public.loja_categorias for select to anon, authenticated using (ativo);
create policy loja_catalogo_produtos_publicos on public.produtos_loja for select to anon, authenticated using (publicado);
create policy loja_catalogo_variantes_publicas on public.loja_variantes for select to anon, authenticated using (ativo and exists(select 1 from public.produtos_loja p where p.id=produto_id and p.publicado));
create policy loja_catalogo_imagens_publicas on public.loja_imagens for select to anon, authenticated using (exists(select 1 from public.produtos_loja p where p.id=produto_id and p.publicado));
-- Admin access requires verified, allowlisted developer, never profile claims.
create policy loja_admin_categorias on public.loja_categorias for all to authenticated using ((select tutti_private.is_authorized_developer())) with check ((select tutti_private.is_authorized_developer()));
create policy loja_admin_produtos on public.produtos_loja for all to authenticated using ((select tutti_private.is_authorized_developer())) with check ((select tutti_private.is_authorized_developer()));
create policy loja_admin_variantes on public.loja_variantes for all to authenticated using ((select tutti_private.is_authorized_developer())) with check ((select tutti_private.is_authorized_developer()));
create policy loja_admin_imagens on public.loja_imagens for all to authenticated using ((select tutti_private.is_authorized_developer())) with check ((select tutti_private.is_authorized_developer()));
create policy loja_admin_promocoes on public.loja_promocoes for all to authenticated using ((select tutti_private.is_authorized_developer())) with check ((select tutti_private.is_authorized_developer()));
create policy loja_admin_estoque_movimentos on public.loja_estoque_movimentos for all to authenticated using ((select tutti_private.is_authorized_developer())) with check ((select tutti_private.is_authorized_developer()));
create policy loja_admin_eventos_pagamento on public.loja_eventos_pagamento for select to authenticated using ((select tutti_private.is_authorized_developer()));
-- Customer address operations are owner-scoped; orders cannot be self-marked paid.
create policy loja_endereco_ler on public.loja_enderecos for select to authenticated using (user_id=(select auth.uid()) or (select tutti_private.is_authorized_developer()));
create policy loja_endereco_inserir on public.loja_enderecos for insert to authenticated with check(user_id=(select auth.uid()));
create policy loja_endereco_editar on public.loja_enderecos for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy loja_cotacoes_ler on public.loja_cotacoes_frete for select to authenticated using (user_id=(select auth.uid()) or (select tutti_private.is_authorized_developer()));
create policy loja_pedidos_ler on public.loja_pedidos for select to authenticated using(user_id=(select auth.uid()) or (select tutti_private.is_authorized_developer()));
create policy loja_pedido_itens_ler on public.loja_pedido_itens for select to authenticated using(exists(select 1 from public.loja_pedidos p where p.id=pedido_id and (p.user_id=(select auth.uid()) or (select tutti_private.is_authorized_developer()))));
create policy loja_envios_ler on public.loja_envios for select to authenticated using(exists(select 1 from public.loja_pedidos p where p.id=pedido_id and (p.user_id=(select auth.uid()) or (select tutti_private.is_authorized_developer()))));
create policy loja_trocas_ler on public.loja_trocas_devolucoes for select to authenticated using(user_id=(select auth.uid()) or (select tutti_private.is_authorized_developer()));
create policy loja_trocas_criar on public.loja_trocas_devolucoes for insert to authenticated with check(user_id=(select auth.uid()) and exists(select 1 from public.loja_pedidos p where p.id=pedido_id and p.user_id=(select auth.uid())));
-- Server-only writes to payment and shipping tables: no client-side INSERT/UPDATE policies.
grant usage on schema public to anon, authenticated;
grant select on public.loja_categorias, public.produtos_loja, public.loja_variantes, public.loja_imagens to anon,authenticated;
grant select on public.loja_promocoes,public.loja_enderecos,public.loja_cotacoes_frete,public.loja_pedidos,public.loja_pedido_itens,public.loja_envios,public.loja_trocas_devolucoes to authenticated;
grant insert,update on public.loja_enderecos to authenticated;
grant insert on public.loja_trocas_devolucoes to authenticated;
grant insert,update,delete on public.loja_categorias,public.produtos_loja,public.loja_variantes,public.loja_imagens,public.loja_promocoes to authenticated;
grant usage,select on all sequences in schema public to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('produtos-loja','produtos-loja',true,5242880,array['image/jpeg','image/png','image/webp','image/avif'])
on conflict(id) do nothing;
create policy loja_storage_admin_upload on storage.objects for insert to authenticated
with check(bucket_id='produtos-loja' and (select tutti_private.is_authorized_developer()));
create policy loja_storage_admin_update on storage.objects for update to authenticated
using(bucket_id='produtos-loja' and (select tutti_private.is_authorized_developer()))
with check(bucket_id='produtos-loja' and (select tutti_private.is_authorized_developer()));
create policy loja_storage_admin_delete on storage.objects for delete to authenticated
using(bucket_id='produtos-loja' and (select tutti_private.is_authorized_developer()));


-- Server-side catalog quote validation (read-only)

-- Tutti Store checkout preflight; STAGING ONLY.
-- Prices, promotions and inventory are read from RLS-protected database tables.
-- No order, payment, reservation, label or shipping charge is created.
create or replace function public.loja_checkout_preflight(p_variante_id bigint, p_quantidade integer)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_product record;
  v_unit_price numeric(12,2);
  v_subtotal numeric(12,2);
  v_discount_pct numeric(5,2) := 0;
  v_discount numeric(12,2);
  v_stock_ok boolean;
begin
  if (select auth.uid()) is null then
    raise exception 'login_required' using errcode='28000';
  end if;
  if p_variante_id is null or p_variante_id < 1 or p_quantidade is null or p_quantidade < 1 or p_quantidade > 10 then
    raise exception 'invalid_checkout_input' using errcode='22023';
  end if;
  select v.id as variante_id, v.sku, v.cor, v.tamanho, v.estoque_disponivel, v.estoque_reservado,
         v.permite_encomenda, v.preco as preco_variante,
         p.id as produto_id,p.nome,p.preco as preco_produto,p.categoria,p.publicado
    into v_product
    from public.loja_variantes v
    join public.produtos_loja p on p.id=v.produto_id
    where v.id=p_variante_id and v.ativo=true and p.publicado=true;
  if not found then
    raise exception 'variant_not_available' using errcode='P0002';
  end if;
  v_unit_price := coalesce(v_product.preco_variante,v_product.preco_produto);
  v_subtotal := round(v_unit_price*p_quantidade,2);
  v_stock_ok := (v_product.estoque_disponivel - v_product.estoque_reservado >= p_quantidade);
  if v_product.categoria='Camisa' then
    select p.desconto_percentual into v_discount_pct
      from public.loja_promocoes p
      where p.ativo=true and p.min_quantidade<=p_quantidade
      order by p.desconto_percentual desc, p.id asc limit 1;
    v_discount_pct := coalesce(v_discount_pct,0);
  end if;
  v_discount := round(v_subtotal*v_discount_pct/100,2);
  return jsonb_build_object(
    'sandbox',true,'variant_id',v_product.variante_id,'sku',v_product.sku,
    'product_id',v_product.produto_id,'product_name',v_product.nome,
    'color',v_product.cor,'size',v_product.tamanho,
    'quantity',p_quantidade,'unit_price',v_unit_price,
    'currency','BRL','subtotal',v_subtotal,'discount',v_discount,
    'promotion_percent',v_discount_pct,'total_without_shipping',v_subtotal-v_discount,
    'stock_available',v_product.estoque_disponivel - v_product.estoque_reservado,
    'can_fulfill',v_stock_ok or v_product.permite_encomenda,
    'mode',case when v_stock_ok then 'pronta_entrega' when v_product.permite_encomenda then 'sob_encomenda' else 'indisponivel' end,
    'shipping_required',true,'payment_enabled',false
  );
end
$$;
revoke all on function public.loja_checkout_preflight(bigint,integer) from public,anon;
grant execute on function public.loja_checkout_preflight(bigint,integer) to authenticated;


-- Promotion read access for authorized checkout validation
create policy loja_promocoes_ativas_para_checkout on public.loja_promocoes
 for select to authenticated using (ativo);

-- Reservation and settlement RPCs: production names intentionally distinct from test RPCs

-- Tutti Store checkout transaction primitives, isolated PRODUCTION REVIEW REQUIRED.
-- Only the server's service_role may execute functions that mutate stock/order state.
alter table public.loja_pedidos
 add column if not exists reserva_expira_em timestamptz,
 add column if not exists metodo_entrega_codigo text;
create index if not exists loja_pedidos_reserva_expira_idx
 on public.loja_pedidos(reserva_expira_em)
 where status='aguardando_pagamento';

create or replace function public.loja_reservar_pedido_live(
 p_user_id uuid,
 p_variante_id bigint,
 p_quantidade integer,
 p_endereco jsonb,
 p_frete jsonb,
 p_frete_valor numeric,
 p_expires_at timestamptz
) returns jsonb
language plpgsql volatile security definer
set search_path=''
as $$
declare
 v public.loja_variantes%rowtype;
 p public.produtos_loja%rowtype;
 v_preco numeric(12,2);
 v_subtotal numeric(12,2);
 v_desconto numeric(12,2) := 0;
 v_pct numeric(5,2) := 0;
 v_pedido_id uuid;
begin
 if current_setting('request.jwt.claim.role',true) is distinct from 'service_role' then
   raise exception 'service_role_required' using errcode='42501';
 end if;
 if p_user_id is null or not exists(select 1 from auth.users where id=p_user_id) then
   raise exception 'invalid_user' using errcode='22023';
 end if;
 if p_quantidade is null or p_quantidade < 1 or p_quantidade > 10 or p_variante_id is null or p_variante_id<1
 or p_expires_at is null or p_expires_at < now()+interval '29 minutes' or p_expires_at > now()+interval '31 minutes'
 or p_frete_valor is null or p_frete_valor < 0 or p_frete_valor>10000
 or p_endereco is null or jsonb_typeof(p_endereco)<>'object'
 or p_frete is null or jsonb_typeof(p_frete)<>'object'
 or coalesce(p_endereco->>'cep','') !~ '^[0-9]{8}$'
 then raise exception 'invalid_reservation' using errcode='22023'; end if;
 select * into v from public.loja_variantes where id=p_variante_id and ativo for update;
 if not found then raise exception 'variant_not_found' using errcode='P0002'; end if;
 select * into p from public.produtos_loja where id=v.produto_id and publicado;
 if not found then raise exception 'product_not_published' using errcode='P0002'; end if;
 if v.estoque_disponivel-v.estoque_reservado < p_quantidade then
   raise exception 'insufficient_physical_stock' using errcode='P0001';
 end if;
 v_preco:=coalesce(v.preco,p.preco);
 v_subtotal:=round(v_preco*p_quantidade,2);
 if p.categoria='Camisa' then
   select desconto_percentual into v_pct from public.loja_promocoes
    where ativo and min_quantidade<=p_quantidade
    order by desconto_percentual desc, id limit 1;
   v_pct:=coalesce(v_pct,0);
 end if;
 v_desconto:=round(v_subtotal*v_pct/100,2);
 update public.loja_variantes set estoque_reservado=estoque_reservado+p_quantidade where id=v.id;
 insert into public.loja_pedidos (user_id,status,subtotal,desconto,frete,total,endereco_snapshot,frete_snapshot,metodo_entrega_codigo,reserva_expira_em)
 values (p_user_id,'aguardando_pagamento',v_subtotal,v_desconto,p_frete_valor,v_subtotal-v_desconto+p_frete_valor,p_endereco,p_frete,p_frete->>'service_id',p_expires_at)
 returning id into v_pedido_id;
 insert into public.loja_pedido_itens(pedido_id,variante_id,sku_snapshot,nome_snapshot,cor_snapshot,tamanho_snapshot,quantidade,preco_unitario)
 values(v_pedido_id,v.id,v.sku,p.nome,v.cor,v.tamanho,p_quantidade,v_preco);
 insert into public.loja_estoque_movimentos(variante_id,pedido_id,tipo,quantidade,motivo)
 values(v.id,v_pedido_id,'reserva',p_quantidade,'Stripe live checkout');
 return jsonb_build_object('id',v_pedido_id,'subtotal',v_subtotal,'discount',v_desconto,'shipping',p_frete_valor,
   'total',v_subtotal-v_desconto+p_frete_valor,'quantity',p_quantidade,'unit_price',v_preco,'product_name',p.nome);
end
$$;

create or replace function public.loja_finalizar_pedido_live(
 p_pedido_id uuid,p_event_id text,p_payment_intent text
) returns text
language plpgsql volatile security definer
set search_path=''
as $$
declare
 v_order public.loja_pedidos%rowtype;
 v_item public.loja_pedido_itens%rowtype;
begin
 if current_setting('request.jwt.claim.role',true) is distinct from 'service_role' then
   raise exception 'service_role_required' using errcode='42501';
 end if;
 if p_event_id is null or length(p_event_id)<5 or p_pedido_id is null then
   raise exception 'invalid_payment_event' using errcode='22023'; end if;
 select * into v_order from public.loja_pedidos where id=p_pedido_id for update;
 if not found then raise exception 'order_not_found' using errcode='P0002';end if;
 if v_order.status='pago' then return 'already_paid';end if;
 if v_order.status<>'aguardando_pagamento' then return 'ignored_status';end if;
 for v_item in select * from public.loja_pedido_itens where pedido_id=p_pedido_id loop
   update public.loja_variantes
    set estoque_reservado=estoque_reservado-v_item.quantidade,
        estoque_disponivel=estoque_disponivel-v_item.quantidade
    where id=v_item.variante_id and estoque_reservado>=v_item.quantidade
     and estoque_disponivel>=v_item.quantidade;
   if not found then raise exception 'invalid_reservation_state' using errcode='23514';end if;
   insert into public.loja_estoque_movimentos(variante_id,pedido_id,tipo,quantidade,motivo)
   values(v_item.variante_id,p_pedido_id,'venda',v_item.quantidade,'Paid Stripe live webhook');
 end loop;
 update public.loja_pedidos set status='pago',stripe_payment_intent_id=nullif(p_payment_intent,''),updated_at=now()
 where id=p_pedido_id;
 insert into public.loja_eventos_pagamento(id,pedido_id,tipo) values(p_event_id,p_pedido_id,'paid') on conflict(id) do nothing;
 return 'paid';
end
$$;

create or replace function public.loja_liberar_reserva_live(
 p_pedido_id uuid,p_event_id text
) returns text
language plpgsql volatile security definer set search_path=''
as $$
declare
 v_order public.loja_pedidos%rowtype;
 v_item public.loja_pedido_itens%rowtype;
begin
 if current_setting('request.jwt.claim.role',true) is distinct from 'service_role' then
   raise exception 'service_role_required' using errcode='42501';
 end if;
 if p_pedido_id is null or p_event_id is null or length(p_event_id)<5 then
   raise exception 'invalid_event' using errcode='22023';end if;
 select * into v_order from public.loja_pedidos where id=p_pedido_id for update;
 if not found then return 'not_found';end if;
 if v_order.status<>'aguardando_pagamento' then return 'ignored_status';end if;
 for v_item in select * from public.loja_pedido_itens where pedido_id=p_pedido_id loop
   update public.loja_variantes set estoque_reservado=estoque_reservado-v_item.quantidade
    where id=v_item.variante_id and estoque_reservado>=v_item.quantidade;
   if not found then raise exception 'invalid_reservation_state' using errcode='23514';end if;
   insert into public.loja_estoque_movimentos(variante_id,pedido_id,tipo,quantidade,motivo)
   values(v_item.variante_id,p_pedido_id,'liberacao',v_item.quantidade,'Stripe live checkout cancelled/expired');
 end loop;
 update public.loja_pedidos set status='cancelado',updated_at=now() where id=p_pedido_id;
 insert into public.loja_eventos_pagamento(id,pedido_id,tipo)
 values(p_event_id,p_pedido_id,'release') on conflict(id) do nothing;
 return 'released';
end
$$;
revoke all on function public.loja_reservar_pedido_live(uuid,bigint,integer,jsonb,jsonb,numeric,timestamptz) from public,anon,authenticated;
revoke all on function public.loja_finalizar_pedido_live(uuid,text,text) from public,anon,authenticated;
revoke all on function public.loja_liberar_reserva_live(uuid,text) from public,anon,authenticated;
grant execute on function public.loja_reservar_pedido_live(uuid,bigint,integer,jsonb,jsonb,numeric,timestamptz) to service_role;
grant execute on function public.loja_finalizar_pedido_live(uuid,text,text) to service_role;
grant execute on function public.loja_liberar_reserva_live(uuid,text) to service_role;
