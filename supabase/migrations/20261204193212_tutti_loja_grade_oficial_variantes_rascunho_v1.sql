
-- Tutti Escola de Música · grade da camisa oficial, catálogo sem vendas.
-- Exclusivamente para o produto previamente cadastrado no projeto comercial.
create table if not exists public.loja_variantes (
  id bigint generated always as identity primary key,
  produto_id bigint not null references public.produtos_loja(id) on delete restrict,
  sku text not null unique check (length(trim(sku)) between 3 and 80),
  cor text not null check (cor in ('Preta','Branca')),
  tamanho text not null check (tamanho in ('P','M','G','GG','G1')),
  preco numeric(12,2) check(preco is null or preco>0),
  estoque_disponivel integer not null default 0 check (estoque_disponivel >= 0),
  estoque_reservado integer not null default 0 check (estoque_reservado >= 0 and estoque_reservado <= estoque_disponivel),
  permite_encomenda boolean not null default false,
  ativo boolean not null default true,
  imagem_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (produto_id,cor,tamanho)
);
create index if not exists loja_variantes_produto_idx on public.loja_variantes(produto_id);
alter table public.loja_variantes enable row level security;
grant select,insert,update on public.loja_variantes to authenticated;
grant usage,select on sequence public.loja_variantes_id_seq to authenticated;
create policy tutti_loja_variantes_admin_select
 on public.loja_variantes for select to authenticated
 using ((select tutti_private.is_authorized_developer()));
-- Não existe política de INSERT/UPDATE/DELETE do navegador: ajustes somente por RPCs validadas.

create table if not exists public.loja_estoque_auditoria (
 id bigint generated always as identity primary key,
 variante_id bigint not null references public.loja_variantes(id) on delete restrict,
 estoque_anterior integer not null check(estoque_anterior>=0),
 estoque_novo integer not null check(estoque_novo>=0),
 motivo text not null check(length(trim(motivo)) between 6 and 500),
 responsavel_id uuid not null references auth.users(id),
 created_at timestamptz not null default now()
);
create index if not exists loja_estoque_auditoria_variante_idx on public.loja_estoque_auditoria(variante_id,created_at desc);
alter table public.loja_estoque_auditoria enable row level security;
grant select on public.loja_estoque_auditoria to authenticated;
create policy tutti_loja_estoque_auditoria_admin_select
 on public.loja_estoque_auditoria for select to authenticated
 using ((select tutti_private.is_authorized_developer()));

create or replace function public.loja_atualizar_estoque_variante(
 p_variante_id bigint,p_novo_estoque integer,p_motivo text
) returns jsonb
language plpgsql volatile security definer set search_path=''
as $$
declare v public.loja_variantes%rowtype;
begin
 if auth.uid() is null or not tutti_private.is_authorized_developer() then
  raise exception 'not_authorized' using errcode='42501';
 end if;
 if p_variante_id is null or p_novo_estoque is null or p_novo_estoque<0 or p_novo_estoque>100000
  or char_length(trim(coalesce(p_motivo,''))) not between 6 and 500 then
  raise exception 'invalid_stock_adjustment' using errcode='22023';
 end if;
 select * into v from public.loja_variantes where id=p_variante_id for update;
 if not found then raise exception 'variant_not_found' using errcode='P0002'; end if;
 if p_novo_estoque < v.estoque_reservado then raise exception 'below_reserved_stock' using errcode='22023'; end if;
 if p_novo_estoque<>v.estoque_disponivel then
  update public.loja_variantes set estoque_disponivel=p_novo_estoque,updated_at=now()
   where id=p_variante_id;
  insert into public.loja_estoque_auditoria(variante_id,estoque_anterior,estoque_novo,motivo,responsavel_id)
   values(p_variante_id,v.estoque_disponivel,p_novo_estoque,trim(p_motivo),auth.uid());
 end if;
 return jsonb_build_object('variant_id',p_variante_id,'before',v.estoque_disponivel,
  'after',p_novo_estoque,'reserved',v.estoque_reservado);
end;
$$;

create or replace function public.loja_atualizar_foto_variante(
 p_variante_id bigint,p_imagem_url text
) returns jsonb language plpgsql volatile security definer set search_path=''
as $$
declare v public.loja_variantes%rowtype;
declare photo text;
begin
 if auth.uid() is null or not tutti_private.is_authorized_developer() then
  raise exception 'not_authorized' using errcode='42501';
 end if;
 select * into v from public.loja_variantes where id=p_variante_id for update;
 if not found then raise exception 'variant_not_found' using errcode='P0002'; end if;
 photo:=nullif(trim(coalesce(p_imagem_url,'')),'');
 if photo is not null and not exists(
  select 1 from public.produtos_loja p where p.id=v.produto_id and
   (photo=any(p.imagens) or photo=p.imagem_principal)
 ) then raise exception 'photo_not_in_product_gallery' using errcode='22023';end if;
 update public.loja_variantes set imagem_url=photo,updated_at=now() where id=p_variante_id;
 return jsonb_build_object('variant_id',p_variante_id,'has_image',photo is not null);
end;
$$;
revoke all on function public.loja_atualizar_estoque_variante(bigint,integer,text) from public,anon;
revoke all on function public.loja_atualizar_foto_variante(bigint,text) from public,anon;
grant execute on function public.loja_atualizar_estoque_variante(bigint,integer,text) to authenticated;
grant execute on function public.loja_atualizar_foto_variante(bigint,text) to authenticated;

-- Registro das dez variantes, nenhuma unidade fictícia e nenhum preço inventado.
insert into public.loja_variantes(produto_id,sku,cor,tamanho,estoque_disponivel,
                                  estoque_reservado,permite_encomenda,ativo)
select p.id,'TUTTI-'||p.id||'-'||c.codigo||'-'||t.tamanho,
       c.cor,t.tamanho,0,0,false,true
from public.produtos_loja p
cross join (values('Preta','PT'),('Branca','BR')) as c(cor,codigo)
cross join (values('P'),('M'),('G'),('GG'),('G1')) as t(tamanho)
where p.id=6 and p.nome='Camisa Oversized Tutti — Coleção Oficial'
  and p.publicado=false
on conflict(produto_id,cor,tamanho) do nothing;
