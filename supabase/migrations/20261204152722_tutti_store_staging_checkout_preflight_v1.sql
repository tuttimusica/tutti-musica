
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
