-- Catálogo de activos físicos de TI e historial de asignaciones.
create table if not exists public.activos_ti (
  id uuid primary key default gen_random_uuid(),
  empresa text not null,
  categoria text not null,
  nombre text not null,
  marca text,
  modelo text,
  codigo_activo text,
  numero_serie text,
  estado text not null default 'disponible' check (estado in ('disponible', 'mantenimiento', 'baja')),
  condicion text not null default 'Bueno' check (condicion in ('Nuevo', 'Bueno', 'Regular', 'Malo')),
  ubicacion text,
  observaciones text,
  creado_por text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists activos_ti_empresa_codigo_uidx
  on public.activos_ti (empresa, lower(codigo_activo))
  where codigo_activo is not null and btrim(codigo_activo) <> '';
create index if not exists activos_ti_empresa_estado_idx
  on public.activos_ti (empresa, estado, categoria);

create table if not exists public.asignaciones_activos (
  id uuid primary key default gen_random_uuid(),
  activo_id uuid not null references public.activos_ti(id),
  empresa text not null,
  colaborador_id text not null,
  colaborador_nombre text not null,
  colaborador_correo text,
  fecha_asignacion date not null default current_date,
  fecha_devolucion date,
  asignado_por text not null,
  created_at timestamptz not null default now(),
  check (fecha_devolucion is null or fecha_devolucion >= fecha_asignacion)
);
create unique index if not exists asignaciones_activos_unica_vigente_uidx
  on public.asignaciones_activos (activo_id) where fecha_devolucion is null;
create index if not exists asignaciones_activos_empresa_colaborador_idx
  on public.asignaciones_activos (empresa, colaborador_id, fecha_devolucion);

create or replace function public.validar_empresa_asignacion_activo()
returns trigger language plpgsql set search_path = public as $$
declare empresa_activo text; empresa_colaborador text;
begin
  select empresa into empresa_activo from public.activos_ti where id = new.activo_id;
  select empresa into empresa_colaborador from public.colaboradores where id::text = new.colaborador_id;
  if empresa_activo is null or empresa_activo <> new.empresa
     or empresa_colaborador is null or empresa_colaborador <> new.empresa then
    raise exception 'El activo, colaborador y asignación deben pertenecer a la misma empresa.';
  end if;
  return new;
end;
$$;
drop trigger if exists asignaciones_activos_validar_empresa on public.asignaciones_activos;
create trigger asignaciones_activos_validar_empresa
  before insert or update of activo_id, colaborador_id, empresa
  on public.asignaciones_activos for each row
  execute function public.validar_empresa_asignacion_activo();

alter table public.activos_ti enable row level security;
alter table public.asignaciones_activos enable row level security;
revoke all on public.activos_ti, public.asignaciones_activos from anon, authenticated;
grant all on public.activos_ti, public.asignaciones_activos to service_role;
