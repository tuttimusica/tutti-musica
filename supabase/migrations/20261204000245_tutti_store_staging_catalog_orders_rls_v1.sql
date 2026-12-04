
-- Tutti Store: STAGING ONLY. No financial operations or production writes.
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
