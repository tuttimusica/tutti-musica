
alter table public.loja_envios
 add column if not exists observacoes_internas text,
 add column if not exists atualizado_em timestamptz not null default now(),
 add column if not exists fonte_rastreio text not null default 'manual'
  check(fonte_rastreio in ('manual','melhor_envio'));
grant select on public.loja_estoque_movimentos to authenticated;

create or replace function public.loja_ajustar_estoque_admin(
 p_variante_id bigint,p_novo_estoque integer,p_motivo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v public.loja_variantes%rowtype; v_diff integer;
begin
 if auth.uid() is null or not tutti_private.is_authorized_developer() then
  raise exception 'not_authorized' using errcode='42501'; end if;
 if p_variante_id is null or p_novo_estoque is null or p_novo_estoque<0 or p_novo_estoque>100000
  or length(trim(coalesce(p_motivo,'')))<6 or length(p_motivo)>450 then
  raise exception 'invalid_adjustment' using errcode='22023';end if;
 select * into v from public.loja_variantes where id=p_variante_id for update;
 if not found then raise exception 'variant_not_found' using errcode='P0002';end if;
 if p_novo_estoque<v.estoque_reservado then raise exception 'stock_below_reserved' using errcode='22023';end if;
 v_diff:=p_novo_estoque-v.estoque_disponivel;
 if v_diff<>0 then
  update public.loja_variantes set estoque_disponivel=p_novo_estoque where id=p_variante_id;
  insert into public.loja_estoque_movimentos(variante_id,tipo,quantidade,motivo)
   values(p_variante_id,'ajuste',abs(v_diff),
    (case when v_diff>0 then '[+]' else '[-]' end)||' '||trim(p_motivo)||' | actor='||auth.uid()::text);
 end if;
 return jsonb_build_object('before',v.estoque_disponivel,'after',p_novo_estoque,'reserved',v.estoque_reservado,'delta',v_diff);
end;
$$;
create or replace function public.loja_alterar_preparacao_admin(
 p_pedido_id uuid,p_novo_status text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare old_status text;
begin
 if auth.uid() is null or not tutti_private.is_authorized_developer() then raise exception 'not_authorized' using errcode='42501';end if;
 if p_novo_status not in ('em_preparacao','em_producao') then raise exception 'invalid_transition' using errcode='22023';end if;
 select status into old_status from public.loja_pedidos where id=p_pedido_id for update;
 if not found then raise exception 'order_not_found' using errcode='P0002';end if;
 if not ((old_status='pago' and p_novo_status in ('em_preparacao','em_producao')) or
  (old_status='em_producao' and p_novo_status='em_preparacao')) then
   raise exception 'invalid_transition' using errcode='22023';end if;
 update public.loja_pedidos set status=p_novo_status,updated_at=now() where id=p_pedido_id;
 return jsonb_build_object('order_id',p_pedido_id,'status',p_novo_status);
end;
$$;
create or replace function public.loja_atualizar_envio_admin(
 p_pedido_id uuid,p_transportadora text,p_modalidade text,p_rastreio text,
 p_etiqueta_ref text,p_estado text,p_observacoes text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare old_order text; old_ship text; track text;
begin
 if auth.uid() is null or not tutti_private.is_authorized_developer() then
  raise exception 'not_authorized' using errcode='42501';end if;
 if p_pedido_id is null or p_estado not in ('pendente','etiqueta_gerada','postado','em_transito','entregue')
  or length(trim(coalesce(p_transportadora,'')))<2 or length(trim(coalesce(p_modalidade,'')))<2
  or length(coalesce(p_rastreio,''))>130 or length(coalesce(p_etiqueta_ref,''))>250
  or length(coalesce(p_observacoes,''))>1000 then
  raise exception 'invalid_shipping_record' using errcode='22023';end if;
 track:=nullif(trim(coalesce(p_rastreio,'')),'');
 if p_estado in ('postado','em_transito','entregue') and track is null then
  raise exception 'tracking_required' using errcode='22023';end if;
 select status into old_order from public.loja_pedidos where id=p_pedido_id for update;
 if not found then raise exception 'order_not_found' using errcode='P0002';end if;
 if old_order not in ('pago','em_preparacao','em_producao','enviado','entregue') then
  raise exception 'order_not_paid' using errcode='22023';end if;
 select status into old_ship from public.loja_envios where pedido_id=p_pedido_id for update;
 if found and
  (case old_ship when 'pendente' then 0 when 'etiqueta_gerada' then 1
    when 'postado' then 2 when 'em_transito' then 3 when 'entregue' then 4 else 5 end)
  >
  (case p_estado when 'pendente' then 0 when 'etiqueta_gerada' then 1
    when 'postado' then 2 when 'em_transito' then 3 when 'entregue' then 4 else 5 end)
 then raise exception 'shipping_status_regression' using errcode='22023';end if;
 insert into public.loja_envios(pedido_id,transportadora,modalidade,status,rastreio,etiqueta_ref,
  observacoes_internas,fonte_rastreio,posted_at,delivered_at,atualizado_em)
 values(p_pedido_id,trim(p_transportadora),trim(p_modalidade),p_estado,track,
  nullif(trim(coalesce(p_etiqueta_ref,'')),''),nullif(trim(coalesce(p_observacoes,'')),''),
  'manual',case when p_estado in ('postado','em_transito','entregue') then now() else null end,
  case when p_estado='entregue' then now() else null end,now())
 on conflict(pedido_id) do update set
  transportadora=excluded.transportadora,modalidade=excluded.modalidade,status=excluded.status,
  rastreio=excluded.rastreio,etiqueta_ref=excluded.etiqueta_ref,
  observacoes_internas=excluded.observacoes_internas,fonte_rastreio='manual',
  posted_at=coalesce(public.loja_envios.posted_at,excluded.posted_at),
  delivered_at=coalesce(public.loja_envios.delivered_at,excluded.delivered_at),
  atualizado_em=now();
 if p_estado='entregue' then
  update public.loja_pedidos set status='entregue',updated_at=now()
   where id=p_pedido_id and status in ('pago','em_preparacao','em_producao','enviado','entregue');
 elsif p_estado in ('postado','em_transito') then
  update public.loja_pedidos set status='enviado',updated_at=now()
   where id=p_pedido_id and status in ('pago','em_preparacao','em_producao','enviado');
 end if;
 return jsonb_build_object('order_id',p_pedido_id,'status',p_estado,'verified_by_carrier',false);
end;
$$;
revoke all on function public.loja_ajustar_estoque_admin(bigint,integer,text) from public,anon;
revoke all on function public.loja_alterar_preparacao_admin(uuid,text) from public,anon;
revoke all on function public.loja_atualizar_envio_admin(uuid,text,text,text,text,text,text) from public,anon;
grant execute on function public.loja_ajustar_estoque_admin(bigint,integer,text) to authenticated;
grant execute on function public.loja_alterar_preparacao_admin(uuid,text) to authenticated;
grant execute on function public.loja_atualizar_envio_admin(uuid,text,text,text,text,text,text) to authenticated;
