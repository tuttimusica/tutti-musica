-- Book fulfillment test migration. Apply to staging only until authorized live release.
ALTER TABLE public.livros_pedidos ADD COLUMN IF NOT EXISTS stripe_payment_intent_id text;
CREATE UNIQUE INDEX IF NOT EXISTS livros_pedidos_payment_intent_unique
 ON public.livros_pedidos(stripe_payment_intent_id)
 WHERE stripe_payment_intent_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.livros_confirmar_pagamento(p_event_id text, p_pedido_id uuid, p_stripe_session_id text, p_total_centavos bigint, p_payment_intent text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o public.livros_pedidos%rowtype;
begin
 if coalesce(auth.role(),'') <> 'service_role' then
  raise exception 'forbidden' using errcode='42501';
 end if;
 if nullif(trim(coalesce(p_event_id,'')),'') is null or p_pedido_id is null
  or nullif(trim(coalesce(p_stripe_session_id,'')),'') is null
  or nullif(trim(coalesce(p_payment_intent,'')),'') is null
  or coalesce(p_total_centavos,-1)<0 then
  raise exception 'invalid_event' using errcode='22023';
 end if;
 select * into o from public.livros_pedidos where id=p_pedido_id for update;
 if not found then raise exception 'order_not_found' using errcode='P0002';end if;
 if o.stripe_session_id is distinct from p_stripe_session_id
   or round(o.total*100)::bigint<>p_total_centavos
   or o.status not in ('pendente','pago')
   or (o.stripe_payment_intent_id is not null and o.stripe_payment_intent_id<>p_payment_intent)
 then raise exception 'payment_mismatch' using errcode='22023';end if;
 if not exists(select 1 from public.livros_pedido_itens where pedido_id=o.id)
 then raise exception 'order_empty' using errcode='22023';end if;
 if exists(select 1 from public.livros_eventos_pagamento where id=p_event_id and processado)
 then return jsonb_build_object('processed',false,'reason','already_processed');end if;
 insert into public.livros_eventos_pagamento(id,pedido_id,tipo,processado)
 values(p_event_id,o.id,'checkout.session.completed',true);
 if o.status='pendente' then
  update public.livros_pedidos set status='pago',
   stripe_payment_intent_id=p_payment_intent where id=o.id;
  insert into public.livros_acessos(user_id,livro_id,origem,pedido_id,situacao)
   select o.user_id,i.livro_id,'compra',o.id,'ativo'
   from public.livros_pedido_itens i where i.pedido_id=o.id
   on conflict(user_id,livro_id) do update set situacao='ativo';
 end if;
 return jsonb_build_object('processed',true,'order_id',o.id);
end;$function$
;

REVOKE ALL ON FUNCTION public.livros_confirmar_pagamento(text,uuid,text,bigint,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.livros_confirmar_pagamento(text,uuid,text,bigint,text) TO service_role;
