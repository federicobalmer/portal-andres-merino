-- Referencia de la migración remota amp_cierre_automatico_eventos_24h.
-- No elimina ni archiva eventos o inscripciones. Los cierres manuales anteriores prevalecen.
create or replace function public.amp_cierre_automatico(fecha text, horario text)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $function$
declare
  dia date;
  h text[];
  hora integer := 23;
  minuto integer := 59;
begin
  if fecha is null or fecha !~ '^\d{4}-\d{2}-\d{2}$' then return null; end if;
  begin
    dia := fecha::date;
  exception when invalid_datetime_format or datetime_field_overflow then
    return null;
  end;
  for h in select regexp_matches(coalesce(horario, ''), '\m([01]?[0-9]|2[0-3]):([0-5][0-9])\M', 'g') loop
    hora := h[1]::integer;
    minuto := h[2]::integer;
  end loop;
  return ((dia + make_time(hora, minuto, 0)) at time zone 'America/Argentina/Mendoza') + interval '24 hours';
end;
$function$;

create or replace function public.amp_reservar_cupo()
returns trigger language plpgsql set search_path = '' as $function$
declare
  f public.formularios_config;
  ocupados bigint;
  cierre_automatico timestamptz;
begin
  select * into f from public.formularios_config where id = new.formulario_id for update;
  if not found or f.estado <> 'abierto' or f.archivado then
    raise exception 'Las inscripciones están cerradas.';
  end if;
  if f.fecha_apertura is not null and clock_timestamp() < f.fecha_apertura then
    raise exception 'Este registro estará disponible el día del evento.';
  end if;
  if f.fecha_cierre is not null and clock_timestamp() >= f.fecha_cierre then
    raise exception 'El plazo de inscripción ya finalizó.';
  end if;
  cierre_automatico := public.amp_cierre_automatico(f.fecha_evento, f.hora_evento);
  if cierre_automatico is not null and clock_timestamp() >= cierre_automatico then
    raise exception 'El evento ya finalizó. Las inscripciones están cerradas.';
  end if;
  new.en_espera := false;
  if f.cupo_maximo is not null then
    select count(*) into ocupados from public.formularios_respuestas where formulario_id = f.id and en_espera = false;
    if ocupados >= f.cupo_maximo then
      if not f.lista_espera then raise exception 'Cupos agotados.'; end if;
      new.en_espera := true;
    end if;
  end if;
  return new;
end;
$function$;

do $qa$
begin
  if public.amp_cierre_automatico('2026-10-29', '18:00 a 20:00 hs') is distinct from '2026-10-30T23:00:00Z'::timestamptz
    or public.amp_cierre_automatico('2026-02-30', '18:00') is not null
    or public.amp_cierre_automatico(null, null) is not null then
    raise exception 'Verificación de cierre automático fallida.';
  end if;
end;
$qa$;

create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'amp-cierre-eventos-24h',
  '* * * * *',
  $job$update public.formularios_config
set estado = 'cerrado'
where estado = 'abierto' and not archivado
  and least(fecha_cierre, public.amp_cierre_automatico(fecha_evento, hora_evento)) <= now();$job$
);

update public.formularios_config
set estado = 'cerrado'
where estado = 'abierto' and not archivado
  and least(fecha_cierre, public.amp_cierre_automatico(fecha_evento, hora_evento)) <= now();
