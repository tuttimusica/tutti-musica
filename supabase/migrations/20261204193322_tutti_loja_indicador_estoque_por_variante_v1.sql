
-- Mantém o indicador geral em estoque sincronizado com a grade física.
create or replace function public.loja_sincronizar_estoque_produto()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 update public.produtos_loja p
 set em_estoque=exists(
    select 1 from public.loja_variantes v
    where v.produto_id=new.produto_id and v.ativo
      and v.estoque_disponivel>v.estoque_reservado
  ),updated_at=now()
 where p.id=new.produto_id;
 return new;
end;
$$;
create trigger tutti_loja_sincronizar_estoque_produto
after insert or update of estoque_disponivel,estoque_reservado,ativo
on public.loja_variantes for each row
execute function public.loja_sincronizar_estoque_produto();
revoke all on function public.loja_sincronizar_estoque_produto() from public,anon,authenticated;
update public.produtos_loja p
 set em_estoque=exists(
  select 1 from public.loja_variantes v where v.produto_id=p.id and v.ativo
   and v.estoque_disponivel>v.estoque_reservado
 ),updated_at=now()
where p.id=6 and p.nome='Camisa Oversized Tutti — Coleção Oficial' and p.publicado=false;
