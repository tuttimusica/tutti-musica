
-- Fase 2: autorização para leitura dos livros adquiridos e capas públicas.
create policy livros_comprados_catalogo on public.livros_digitais for select to authenticated
 using(exists(select 1 from public.livros_acessos a where a.livro_id=id and a.user_id=(select auth.uid()) and a.situacao='ativo'));
create policy livros_arquivos_comprados on public.livros_arquivos for select to authenticated
 using(exists(select 1 from public.livros_acessos a where a.livro_id=livro_id and a.user_id=(select auth.uid()) and a.situacao='ativo'));
create policy livros_pdf_comprador_select on storage.objects for select to authenticated
 using(bucket_id='tutti-livros' and exists(
   select 1 from public.livros_arquivos f
   join public.livros_acessos a on a.livro_id=f.livro_id
   where f.storage_path=name and a.user_id=(select auth.uid()) and a.situacao='ativo'
 ));
create policy livros_progresso_admin on public.livros_progresso for select to authenticated
 using ((select tutti_private.is_authorized_developer()));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('tutti-livros-capas','tutti-livros-capas',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
create policy livros_capa_publica_select on storage.objects for select to anon,authenticated
 using(bucket_id='tutti-livros-capas');
create policy livros_capa_admin_insert on storage.objects for insert to authenticated
 with check(bucket_id='tutti-livros-capas' and (select tutti_private.is_authorized_developer()));
create policy livros_capa_admin_update on storage.objects for update to authenticated
 using(bucket_id='tutti-livros-capas' and (select tutti_private.is_authorized_developer()))
 with check(bucket_id='tutti-livros-capas' and (select tutti_private.is_authorized_developer()));
create policy livros_capa_admin_delete on storage.objects for delete to authenticated
 using(bucket_id='tutti-livros-capas' and (select tutti_private.is_authorized_developer()));
