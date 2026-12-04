
-- Official Tutti Store: DRAFT CATALOG ONLY. No checkout, no sales, no shipping.
create table if not exists public.produtos_loja (
 id bigint generated always as identity primary key,
 nome text not null check(length(trim(nome)) between 2 and 180),
 descricao text not null default '',
 preco numeric(12,2) not null check(preco > 0),
 preco_original numeric(12,2) check(preco_original is null or preco_original>0),
 categoria text not null default 'Camisa',
 badge text,
 em_estoque boolean not null default false,
 publicado boolean not null default false check(publicado=false),
 ordem integer not null default 0,
 imagens text[] not null default '{}',
 imagem_principal text,
 imagem_url text,
 peso_gramas integer check(peso_gramas between 1 and 30000),
 comprimento_cm numeric(8,2) check(comprimento_cm>0),
 largura_cm numeric(8,2) check(largura_cm>0),
 altura_cm numeric(8,2) check(altura_cm>0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.produtos_loja enable row level security;
grant select on public.produtos_loja to anon,authenticated;
grant insert,update,delete on public.produtos_loja to authenticated;
grant usage,select on sequence public.produtos_loja_id_seq to authenticated;
create policy tutti_loja_produtos_admin_draft_only
 on public.produtos_loja for all to authenticated
 using ((select tutti_private.is_authorized_developer()))
 with check ((select tutti_private.is_authorized_developer()) and publicado=false);
create policy tutti_loja_produtos_publicados_read
 on public.produtos_loja for select to anon,authenticated
 using (publicado);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('produtos-loja','produtos-loja',true,5242880,array['image/jpeg','image/png','image/webp','image/avif']::text[])
on conflict(id) do nothing;
create policy tutti_loja_fotos_admin_insert
 on storage.objects for insert to authenticated
 with check(bucket_id='produtos-loja' and (select tutti_private.is_authorized_developer()));
create policy tutti_loja_fotos_admin_update
 on storage.objects for update to authenticated
 using(bucket_id='produtos-loja' and (select tutti_private.is_authorized_developer()))
 with check(bucket_id='produtos-loja' and (select tutti_private.is_authorized_developer()));
create policy tutti_loja_fotos_admin_delete
 on storage.objects for delete to authenticated
 using(bucket_id='produtos-loja' and (select tutti_private.is_authorized_developer()));
create policy tutti_loja_fotos_admin_select
 on storage.objects for select to authenticated
 using(bucket_id='produtos-loja' and (select tutti_private.is_authorized_developer()));
