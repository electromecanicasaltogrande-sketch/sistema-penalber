-- Caja diaria: apertura con fondo inicial, ingresos/egresos manuales, arqueos (parciales y de cierre)
-- y cierre con lo contado, lo esperado y la diferencia.

create table if not exists public.cajas (
  id uuid primary key default gen_random_uuid(),
  estado text not null default 'abierta' check (estado in ('abierta', 'cerrada')),
  abierta_en timestamptz not null default now(),
  abierta_por uuid default auth.uid(),
  abierta_por_nombre text not null default '',
  fondo_inicial numeric(12, 2) not null default 0,
  cerrada_en timestamptz,
  cerrada_por_nombre text,
  efectivo_esperado numeric(12, 2),
  efectivo_contado numeric(12, 2),
  diferencia numeric(12, 2),
  fondo_siguiente numeric(12, 2),
  retiro numeric(12, 2),
  billetes jsonb,
  resumen jsonb,
  observaciones text not null default ''
);

-- Una sola caja abierta a la vez
create unique index if not exists cajas_una_abierta on public.cajas ((true)) where estado = 'abierta';
create index if not exists cajas_abierta_en_idx on public.cajas (abierta_en desc);

create table if not exists public.caja_movimientos (
  id uuid primary key default gen_random_uuid(),
  caja_id uuid not null references public.cajas (id) on delete cascade,
  tipo text not null check (tipo in ('ingreso', 'egreso')),
  categoria text not null default 'Otro',
  concepto text not null default '',
  monto numeric(12, 2) not null check (monto > 0),
  creado_por uuid default auth.uid(),
  creado_por_nombre text not null default '',
  creado_en timestamptz not null default now()
);
create index if not exists caja_movimientos_caja_idx on public.caja_movimientos (caja_id);

create table if not exists public.caja_arqueos (
  id uuid primary key default gen_random_uuid(),
  caja_id uuid not null references public.cajas (id) on delete cascade,
  tipo text not null default 'parcial' check (tipo in ('parcial', 'cierre')),
  billetes jsonb not null default '{}'::jsonb,
  contado numeric(12, 2) not null default 0,
  esperado numeric(12, 2) not null default 0,
  diferencia numeric(12, 2) not null default 0,
  observaciones text not null default '',
  hecho_por uuid default auth.uid(),
  hecho_por_nombre text not null default '',
  creado_en timestamptz not null default now()
);
create index if not exists caja_arqueos_caja_idx on public.caja_arqueos (caja_id);

alter table public.cajas enable row level security;
alter table public.caja_movimientos enable row level security;
alter table public.caja_arqueos enable row level security;

-- Todos los usuarios pueden abrir, cargar movimientos, arquear y cerrar.
-- Borrar movimientos o cajas, y modificar una caja ya cerrada, solo administradores.
drop policy if exists "cajas_select" on public.cajas;
drop policy if exists "cajas_insert" on public.cajas;
drop policy if exists "cajas_update" on public.cajas;
drop policy if exists "cajas_delete" on public.cajas;
create policy "cajas_select" on public.cajas for select to authenticated using (true);
create policy "cajas_insert" on public.cajas for insert to authenticated with check (true);
create policy "cajas_update" on public.cajas for update to authenticated using (estado = 'abierta' or public.es_admin());
create policy "cajas_delete" on public.cajas for delete to authenticated using (public.es_admin());

drop policy if exists "caja_mov_select" on public.caja_movimientos;
drop policy if exists "caja_mov_insert" on public.caja_movimientos;
drop policy if exists "caja_mov_delete" on public.caja_movimientos;
create policy "caja_mov_select" on public.caja_movimientos for select to authenticated using (true);
create policy "caja_mov_insert" on public.caja_movimientos for insert to authenticated
  with check (exists (select 1 from public.cajas c where c.id = caja_id and c.estado = 'abierta'));
create policy "caja_mov_delete" on public.caja_movimientos for delete to authenticated using (public.es_admin());

drop policy if exists "caja_arq_select" on public.caja_arqueos;
drop policy if exists "caja_arq_insert" on public.caja_arqueos;
drop policy if exists "caja_arq_delete" on public.caja_arqueos;
create policy "caja_arq_select" on public.caja_arqueos for select to authenticated using (true);
create policy "caja_arq_insert" on public.caja_arqueos for insert to authenticated with check (true);
create policy "caja_arq_delete" on public.caja_arqueos for delete to authenticated using (public.es_admin());

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'cajas') then
    alter publication supabase_realtime add table public.cajas;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'caja_movimientos') then
    alter publication supabase_realtime add table public.caja_movimientos;
  end if;
end $$;
