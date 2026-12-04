
-- Tutti Store checkout transaction primitives, isolated STAGING project only.
-- Only the server's service_role may execute functions that mutate stock/order state.
alter table public.loja_pedidos
 add column if not exists reserva_expira_em timestamptz,
 add column if not exists metodo_entrega_codigo text;
create index if not exists loja_pedidos_reserva_expira_idx
 on public.loja_pedidos(reserva_expira_em)
 where status='aguardando_pagamento';

create or replace function public.loja_reservar_pedido_teste(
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
 values(v.id,v_pedido_id,'reserva',p_quantidade,'Stripe sandbox checkout');
 return jsonb_build_object('id',v_pedido_id,'subtotal',v_subtotal,'discount',v_desconto,'shipping',p_frete_valor,
   'total',v_subtotal-v_desconto+p_frete_valor,'quantity',p_quantidade,'unit_price',v_preco,'product_name',p.nome);
end
$$;

create or replace function public.loja_finalizar_pedido_teste(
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
   values(v_item.variante_id,p_pedido_id,'venda',v_item.quantidade,'Paid Stripe sandbox webhook');
 end loop;
 update public.loja_pedidos set status='pago',stripe_payment_intent_id=nullif(p_payment_intent,''),updated_at=now()
 where id=p_pedido_id;
 insert into public.loja_eventos_pagamento(id,pedido_id,tipo) values(p_event_id,p_pedido_id,'paid') on conflict(id) do nothing;
 return 'paid';
end
$$;

create or replace function public.loja_liberar_reserva_teste(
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
   values(v_item.variante_id,p_pedido_id,'liberacao',v_item.quantidade,'Stripe sandbox checkout cancelled/expired');
 end loop;
 update public.loja_pedidos set status='cancelado',updated_at=now() where id=p_pedido_id;
 insert into public.loja_eventos_pagamento(id,pedido_id,tipo)
 values(p_event_id,p_pedido_id,'release') on conflict(id) do nothing;
 return 'released';
end
$$;
revoke all on function public.loja_reservar_pedido_teste(uuid,bigint,integer,jsonb,jsonb,numeric,timestamptz) from public,anon,authenticated;
revoke all on function public.loja_finalizar_pedido_teste(uuid,text,text) from public,anon,authenticated;
revoke all on function public.loja_liberar_reserva_teste(uuid,text) from public,anon,authenticated;
grant execute on function public.loja_reservar_pedido_teste(uuid,bigint,integer,jsonb,jsonb,numeric,timestamptz) to service_role;
grant execute on function public.loja_finalizar_pedido_teste(uuid,text,text) to service_role;
grant execute on function public.loja_liberar_reserva_teste(uuid,text) to service_role;
