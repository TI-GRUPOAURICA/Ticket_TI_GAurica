-- Comentarios operativos asociados al colaborador de la tabla maestra.
create table if not exists public.activos_ti_comentarios (
  id uuid primary key default gen_random_uuid(),
  colaborador_id text not null,
  empresa text not null,
  comentario text not null check (char_length(btrim(comentario)) between 1 and 2000),
  creado_por text not null,
  created_at timestamptz not null default now()
);

create index if not exists activos_ti_comentarios_persona_idx
  on public.activos_ti_comentarios (empresa, colaborador_id, created_at desc);

create or replace function public.validar_empresa_comentario_activo()
returns trigger language plpgsql set search_path = public as $$
declare empresa_colaborador text;
begin
  select empresa into empresa_colaborador
  from public.colaboradores
  where id::text = new.colaborador_id;
  if empresa_colaborador is null or empresa_colaborador <> new.empresa then
    raise exception 'El comentario y colaborador deben pertenecer a la misma empresa.';
  end if;
  return new;
end;
$$;

drop trigger if exists activos_ti_comentarios_validar_empresa on public.activos_ti_comentarios;
create trigger activos_ti_comentarios_validar_empresa
  before insert or update of colaborador_id, empresa
  on public.activos_ti_comentarios for each row
  execute function public.validar_empresa_comentario_activo();

alter table public.activos_ti_comentarios enable row level security;
revoke all on public.activos_ti_comentarios from anon, authenticated;
grant all on public.activos_ti_comentarios to service_role;
