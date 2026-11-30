create table if not exists public.eset_dispositivos (
  eset_uuid text primary key,
  empresa text not null,
  hostname text,
  display_name text,
  functionality_status text,
  functionality_problem_count integer not null default 0,
  last_sync_time timestamptz,
  active_products jsonb not null default '[]'::jsonb,
  deployed_components jsonb not null default '[]'::jsonb,
  device_type text,
  enrollment_status text,
  snapshot_id uuid not null,
  sincronizado_en timestamptz not null default now(),
  activo boolean not null default true
);
create index if not exists eset_dispositivos_empresa_activo_idx on public.eset_dispositivos (empresa, activo);
create index if not exists eset_dispositivos_hostname_idx on public.eset_dispositivos (upper(hostname));
alter table public.eset_dispositivos enable row level security;
revoke all on public.eset_dispositivos from anon, authenticated;
grant all on public.eset_dispositivos to service_role;
