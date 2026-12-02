-- Genera códigos únicos por empresa y categoría al crear un activo.
create table if not exists public.activos_ti_secuencias (
  empresa text not null,
  categoria_codigo text not null,
  ultimo_numero integer not null default 0,
  primary key (empresa, categoria_codigo)
);

alter table public.activos_ti_secuencias enable row level security;
revoke all on public.activos_ti_secuencias from anon, authenticated;
grant all on public.activos_ti_secuencias to service_role;

create or replace function public.generar_codigo_activo_ti()
returns trigger language plpgsql security invoker set search_path = public as $$
declare
  prefijo_empresa text;
  prefijo_categoria text;
  siguiente_numero integer;
begin
  if new.codigo_activo is not null and btrim(new.codigo_activo) <> '' then
    return new;
  end if;

  prefijo_empresa := case upper(btrim(new.empresa))
    when 'AURICA' then 'AUR'
    when 'METALAB' then 'MET'
    when 'MINERALAB' then 'MIN'
    when 'GIANLU' then 'GIA'
    when 'TERRIMETAL' then 'TER'
    when 'ALENCORSRL' then 'ALE'
    when 'MAPAJOYA' then 'MAP'
    else left(regexp_replace(upper(btrim(new.empresa)), '[^A-Z0-9]', '', 'g'), 3)
  end;

  prefijo_categoria := case lower(btrim(new.categoria))
    when 'mouse' then 'MOU'
    when 'teclado' then 'TEC'
    when 'mousepad' then 'MPD'
    when 'monitor' then 'MON'
    when 'hub / dock' then 'HUB'
    when 'hub' then 'HUB'
    when 'dock' then 'HUB'
    when 'cargador' then 'CAR'
    when 'audífonos' then 'AUD'
    when 'audifonos' then 'AUD'
    when 'adaptador' then 'ADA'
    when 'accesorio' then 'ACC'
    when 'otro' then 'OTR'
    else left(regexp_replace(upper(btrim(new.categoria)), '[^A-Z0-9]', '', 'g'), 3)
  end;

  insert into public.activos_ti_secuencias (empresa, categoria_codigo, ultimo_numero)
  values (upper(btrim(new.empresa)), prefijo_categoria, 1)
  on conflict (empresa, categoria_codigo)
  do update set ultimo_numero = public.activos_ti_secuencias.ultimo_numero + 1
  returning ultimo_numero into siguiente_numero;

  new.codigo_activo := prefijo_empresa || '-' || prefijo_categoria || '-' || lpad(siguiente_numero::text, 3, '0');
  return new;
end;
$$;

drop trigger if exists activos_ti_generar_codigo on public.activos_ti;
create trigger activos_ti_generar_codigo
  before insert on public.activos_ti
  for each row execute function public.generar_codigo_activo_ti();
