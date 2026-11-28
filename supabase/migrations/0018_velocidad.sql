-- Velocidad: índices en las tablas grandes y ranking de "más vendidos" calculado en la base.

create index if not exists venta_items_venta_idx on public.venta_items (venta_id);
create index if not exists cta_cte_pagos_cliente_idx on public.cta_cte_pagos (cliente_id);
create index if not exists cta_cte_pago_aplicaciones_pago_idx on public.cta_cte_pago_aplicaciones (pago_id);
create index if not exists cta_cte_pago_aplicaciones_comprobante_idx on public.cta_cte_pago_aplicaciones (comprobante_id);
create index if not exists factura_compra_items_factura_idx on public.factura_compra_items (factura_id);
create index if not exists facturas_compra_fecha_idx on public.facturas_compra (fecha_factura);
create index if not exists facturas_compra_pendientes_idx on public.facturas_compra (fecha_factura) where not pagada;
create index if not exists cheques_pendientes_idx on public.cheques (fecha_vencimiento) where not cobrado;
create index if not exists presupuestos_venta_creado_idx on public.presupuestos_venta (creado_en);

-- Artículos más vendidos entre dos fechas, ya agrupados (código + marca; sin código, por descripción).
-- p_orden: 'unidades' | 'ventas' | 'importe'. Las notas de crédito restan.
create or replace function public.mas_vendidos(p_desde timestamptz, p_hasta timestamptz, p_orden text default 'unidades', p_limite int default 100)
returns table (clave text, codigo text, marca text, descripcion text, unidades numeric, importe numeric, veces bigint)
language sql
stable
security invoker
set search_path = public
as $$
  with renglones as (
    select
      case
        when coalesce(trim(i.codigo), '') = '' then '#' || lower(trim(i.descripcion))
        else lower(trim(i.codigo)) || '|' || lower(coalesce(trim(i.marca), ''))
      end as clave,
      coalesce(trim(i.codigo), '') as codigo,
      coalesce(trim(i.marca), '') as marca,
      i.descripcion,
      case when v.doc_type like 'nc\_%' then -1 else 1 end as signo,
      i.cantidad,
      i.precio
    from public.venta_items i
    join public.ventas v on v.id = i.venta_id
    where v.creado_en >= p_desde and v.creado_en <= p_hasta
  ),
  agrupado as (
    select
      clave,
      min(codigo) as codigo,
      min(marca) as marca,
      min(descripcion) as descripcion,
      sum(signo * cantidad) as unidades,
      sum(signo * cantidad * precio) as importe,
      count(*) filter (where signo = 1) as veces
    from renglones
    group by clave
  )
  select * from agrupado
  where unidades > 0
  order by
    case p_orden when 'ventas' then veces::numeric when 'importe' then importe else unidades end desc,
    importe desc
  limit greatest(1, least(p_limite, 500));
$$;

grant execute on function public.mas_vendidos(timestamptz, timestamptz, text, int) to authenticated;
