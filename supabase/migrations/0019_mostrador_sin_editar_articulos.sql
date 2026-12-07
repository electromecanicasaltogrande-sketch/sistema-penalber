-- El usuario de mostrador puede ver los artículos y vender (lo que descuenta stock), pero no
-- crear, editar ni borrar artículos ni importar listas: eso queda solo para administradores.

drop policy if exists "articulos_insert_authenticated" on public.articulos;
drop policy if exists "articulos_update_authenticated" on public.articulos;
drop policy if exists "articulos_insert_admin" on public.articulos;
drop policy if exists "articulos_update_admin" on public.articulos;
drop policy if exists "articulos_delete_admin" on public.articulos;

create policy "articulos_insert_admin" on public.articulos for insert to authenticated with check (public.es_admin());
create policy "articulos_update_admin" on public.articulos for update to authenticated using (public.es_admin());
create policy "articulos_delete_admin" on public.articulos for delete to authenticated using (public.es_admin());

-- Vender y devolver mueven el stock con permisos propios, así siguen funcionando desde el mostrador.
create or replace function public.descontar_stock(p_articulo_id uuid, p_cantidad numeric)
returns void
language sql
security definer
set search_path = public
as $$
  update public.articulos set stock = greatest(0, stock - p_cantidad) where id = p_articulo_id;
$$;

create or replace function public.devolver_stock(p_articulo_id uuid, p_cantidad numeric)
returns void
language sql
security definer
set search_path = public
as $$
  update public.articulos set stock = stock + p_cantidad where id = p_articulo_id;
$$;

grant execute on function public.descontar_stock(uuid, numeric) to authenticated;
grant execute on function public.devolver_stock(uuid, numeric) to authenticated;

-- Fotos de artículos: subir o cambiar también queda para administradores.
drop policy if exists "articulos_fotos_authenticated_write" on storage.objects;
drop policy if exists "articulos_fotos_authenticated_update" on storage.objects;
drop policy if exists "articulos_fotos_authenticated_delete" on storage.objects;
drop policy if exists "articulos_fotos_admin_write" on storage.objects;
drop policy if exists "articulos_fotos_admin_update" on storage.objects;
drop policy if exists "articulos_fotos_admin_delete" on storage.objects;
create policy "articulos_fotos_admin_write" on storage.objects for insert to authenticated
  with check (bucket_id = 'articulos-fotos' and public.es_admin());
create policy "articulos_fotos_admin_update" on storage.objects for update to authenticated
  using (bucket_id = 'articulos-fotos' and public.es_admin());
create policy "articulos_fotos_admin_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'articulos-fotos' and public.es_admin());
