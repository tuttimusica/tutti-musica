
create or replace function public.loja_admin_verificado()
returns boolean language sql stable security invoker set search_path=''
as $$ select coalesce((select tutti_private.is_authorized_developer()),false) $$;
revoke all on function public.loja_admin_verificado() from public,anon;
grant execute on function public.loja_admin_verificado() to authenticated;
