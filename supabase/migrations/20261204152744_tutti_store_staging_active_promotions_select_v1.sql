create policy loja_promocoes_ativas_para_checkout on public.loja_promocoes
 for select to authenticated using (ativo);