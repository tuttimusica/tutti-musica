
-- Tutti Biblioteca Digital: primeira etapa, sem vendas ou acesso concedido.
create table if not exists public.livros_digitais (
 id uuid primary key default gen_random_uuid(),
 titulo text not null check(length(trim(titulo)) between 3 and 200),
 autor text not null default 'Tutti Escola de Música',
 descricao text not null default '',
 instrumento text not null default 'Geral',
 nivel text not null default 'Todos os níveis',
 preco numeric(12,2) not null default 0 check(preco>=0),
 capa_url text,
 amostra_url text,
 status text not null default 'rascunho' check(status in ('rascunho','em_breve','disponivel','arquivado')),
 ordem integer not null default 0,
 criado_em timestamptz not null default now(),
 atualizado_em timestamptz not null default now(),
 constraint livros_digitais_sem_vendas_antecipadas check (status <> 'disponivel')
);
create table if not exists public.livros_arquivos (
 id uuid primary key default gen_random_uuid(),
 livro_id uuid not null references public.livros_digitais(id) on delete restrict,
 versao integer not null check(versao>0),
 storage_bucket text not null default 'tutti-livros' check(storage_bucket='tutti-livros'),
 storage_path text not null unique check(length(trim(storage_path))>5),
 bytes bigint check(bytes is null or bytes>0),
 sha256 text,
 criado_em timestamptz not null default now(),
 unique(livro_id,versao)
);
create table if not exists public.livros_pedidos (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id),
 status text not null default 'pendente' check(status in ('pendente','pago','falhou','cancelado','reembolsado')),
 total numeric(12,2) not null check(total>=0),
 moeda text not null default 'BRL' check(moeda='BRL'),
 stripe_session_id text unique,
 criado_em timestamptz not null default now()
);
create table if not exists public.livros_pedido_itens (
 id uuid primary key default gen_random_uuid(),
 pedido_id uuid not null references public.livros_pedidos(id) on delete restrict,
 livro_id uuid not null references public.livros_digitais(id) on delete restrict,
 preco_pago numeric(12,2) not null check(preco_pago>=0),
 unique(pedido_id,livro_id)
);
create table if not exists public.livros_acessos (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id),
 livro_id uuid not null references public.livros_digitais(id) on delete restrict,
 origem text not null check(origem in ('compra','cortesia','administrativo')),
 pedido_id uuid references public.livros_pedidos(id),
 situacao text not null default 'ativo' check(situacao in ('ativo','revogado')),
 criado_em timestamptz not null default now(),
 unique(user_id,livro_id)
);
create table if not exists public.livros_eventos_pagamento (
 id text primary key, pedido_id uuid references public.livros_pedidos(id),
 tipo text not null, processado boolean not null default false,
 criado_em timestamptz not null default now()
);
create table if not exists public.livros_downloads (
 id bigint generated always as identity primary key,
 livro_id uuid not null references public.livros_digitais(id),
 user_id uuid not null references auth.users(id),
 tipo text not null check(tipo in ('leitura','download')),
 criado_em timestamptz not null default now()
);
create table if not exists public.livros_progresso (
 user_id uuid not null references auth.users(id),
 livro_id uuid not null references public.livros_digitais(id),
 pagina integer not null default 1 check(pagina>0),
 atualizado_em timestamptz not null default now(),
 primary key(user_id,livro_id)
);
create index if not exists idx_livros_pedidos_user on public.livros_pedidos(user_id,criado_em desc);
create index if not exists idx_livros_acessos_user on public.livros_acessos(user_id);
create index if not exists idx_livros_downloads_user on public.livros_downloads(user_id,criado_em desc);

do $$ declare tbl text; begin
 foreach tbl in array array['livros_digitais','livros_arquivos','livros_pedidos','livros_pedido_itens','livros_acessos','livros_eventos_pagamento','livros_downloads','livros_progresso']
 loop execute format('alter table public.%I enable row level security',tbl); end loop;
end $$;
grant usage on schema public to anon,authenticated;
grant select on public.livros_digitais to anon,authenticated;
grant insert,update,delete on public.livros_digitais to authenticated;
grant select,insert,update,delete on public.livros_arquivos to authenticated;
grant select on public.livros_pedidos,public.livros_pedido_itens,public.livros_acessos,public.livros_downloads to authenticated;
grant select,insert,update on public.livros_progresso to authenticated;
-- Sem permissões de escrita de compras, acessos e eventos no cliente.
create policy livros_catalogo_publico on public.livros_digitais for select to anon,authenticated
 using(status in ('em_breve','disponivel'));
create policy livros_catalogo_admin on public.livros_digitais for all to authenticated
 using ((select tutti_private.is_authorized_developer()))
 with check ((select tutti_private.is_authorized_developer()) and status<>'disponivel');
create policy livros_arquivos_admin on public.livros_arquivos for all to authenticated
 using ((select tutti_private.is_authorized_developer()))
 with check ((select tutti_private.is_authorized_developer()));
create policy livros_pedidos_dono on public.livros_pedidos for select to authenticated
 using (user_id=(select auth.uid()));
create policy livros_pedidos_admin on public.livros_pedidos for select to authenticated
 using ((select tutti_private.is_authorized_developer()));
create policy livros_pedido_itens_dono on public.livros_pedido_itens for select to authenticated
 using(exists(select 1 from public.livros_pedidos p where p.id=pedido_id and p.user_id=(select auth.uid())));
create policy livros_pedido_itens_admin on public.livros_pedido_itens for select to authenticated
 using ((select tutti_private.is_authorized_developer()));
create policy livros_acessos_dono on public.livros_acessos for select to authenticated
 using(user_id=(select auth.uid()));
create policy livros_acessos_admin on public.livros_acessos for select to authenticated
 using ((select tutti_private.is_authorized_developer()));
create policy livros_downloads_dono on public.livros_downloads for select to authenticated
 using(user_id=(select auth.uid()));
create policy livros_downloads_admin on public.livros_downloads for select to authenticated
 using ((select tutti_private.is_authorized_developer()));
create policy livros_progresso_dono on public.livros_progresso for all to authenticated
 using(user_id=(select auth.uid()) and exists(select 1 from public.livros_acessos a where a.user_id=(select auth.uid()) and a.livro_id=livros_progresso.livro_id and a.situacao='ativo'))
 with check(user_id=(select auth.uid()) and exists(select 1 from public.livros_acessos a where a.user_id=(select auth.uid()) and a.livro_id=livros_progresso.livro_id and a.situacao='ativo'));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('tutti-livros','tutti-livros',false,52428800,array['application/pdf'])
 on conflict(id) do nothing;
create policy livros_pdf_admin_insert on storage.objects for insert to authenticated
 with check(bucket_id='tutti-livros' and (select tutti_private.is_authorized_developer()));
create policy livros_pdf_admin_select on storage.objects for select to authenticated
 using(bucket_id='tutti-livros' and (select tutti_private.is_authorized_developer()));
create policy livros_pdf_admin_update on storage.objects for update to authenticated
 using(bucket_id='tutti-livros' and (select tutti_private.is_authorized_developer()))
 with check(bucket_id='tutti-livros' and (select tutti_private.is_authorized_developer()));
create policy livros_pdf_admin_delete on storage.objects for delete to authenticated
 using(bucket_id='tutti-livros' and (select tutti_private.is_authorized_developer()));
-- Downloads do comprador somente mediante endpoint autenticado, a ser ativado após homologação.
