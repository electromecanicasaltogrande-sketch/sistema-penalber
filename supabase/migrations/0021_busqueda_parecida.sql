-- Búsqueda de artículos tolerante a errores de tipeo ("alternadro", "bosh", "arrnque").
-- Se usa solo cuando la búsqueda normal no encuentra nada.

create extension if not exists pg_trgm;

-- Texto de búsqueda de un artículo: descripción + marca + rubro, en minúsculas
create or replace function public.articulo_texto_busqueda(p_descripcion text, p_marca text, p_rubro text)
returns text
language sql
immutable
parallel safe
as $$
  select lower(coalesce(p_descripcion, '') || ' ' || coalesce(p_marca, '') || ' ' || coalesce(p_rubro, ''));
$$;

create index if not exists articulos_texto_busqueda_trgm_idx
  on public.articulos using gin (public.articulo_texto_busqueda(descripcion, marca, rubro) gin_trgm_ops);

create index if not exists articulos_rubro_trgm_idx on public.articulos using gin (rubro gin_trgm_ops);

-- Cada palabra escrita tiene que parecerse a alguna palabra del artículo.
-- Ordena por parecido (lo más parecido primero).
create or replace function public.buscar_articulos_parecidos(p_texto text, p_limite int default 20)
returns setof public.articulos
language plpgsql
volatile
set search_path = public
as $$
declare
  v_palabras text[];
  v_larga text;
begin
  v_palabras := array(
    select w from unnest(regexp_split_to_array(lower(trim(coalesce(p_texto, ''))), '\s+')) w
    where length(w) >= 2
    limit 6
  );
  if coalesce(array_length(v_palabras, 1), 0) = 0 then
    return;
  end if;
  select w into v_larga from unnest(v_palabras) w order by length(w) desc limit 1;

  perform set_config('pg_trgm.word_similarity_threshold', '0.45', true);

  return query
    select a.*
    from public.articulos a
    where v_larga <% public.articulo_texto_busqueda(a.descripcion, a.marca, a.rubro)
      and (
        select bool_and(
          w <% public.articulo_texto_busqueda(a.descripcion, a.marca, a.rubro)
          or word_similarity(w, public.articulo_texto_busqueda(a.descripcion, a.marca, a.rubro)) >= 0.3
        )
        from unnest(v_palabras) w
      )
    order by (
      select sum(word_similarity(w, public.articulo_texto_busqueda(a.descripcion, a.marca, a.rubro)))
      from unnest(v_palabras) w
    ) desc, a.codigo
    limit greatest(1, least(coalesce(p_limite, 20), 100));
end;
$$;

grant execute on function public.buscar_articulos_parecidos(text, int) to authenticated;
grant execute on function public.articulo_texto_busqueda(text, text, text) to authenticated;
