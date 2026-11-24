begin;
alter table public.formularios_config add column if not exists archivado boolean not null default false;
create index if not exists amp_respuestas_cupo on public.formularios_respuestas(formulario_id,en_espera);
create table if not exists public.amp_correos (
 respuesta_id uuid primary key references public.formularios_respuestas(id) on delete cascade,
 formulario_id uuid not null references public.formularios_config(id),
 estado text not null default 'pendiente' check (estado in ('pendiente','enviado')),
 intentos integer not null default 0, ultimo_error text, creado_at timestamptz not null default now(), enviado_at timestamptz
);
alter table public.amp_correos enable row level security;
create index if not exists amp_correos_pendientes on public.amp_correos(formulario_id,estado);
create table if not exists public.amp_actas (
 id uuid primary key default gen_random_uuid(), campana text not null, criterio text not null,
 resultados jsonb not null, creado_at timestamptz not null default now()
);
alter table public.amp_actas enable row level security;
revoke all on public.amp_correos, public.amp_actas from anon, authenticated;
grant all on public.amp_correos, public.amp_actas to service_role;
create or replace function public.amp_reservar_cupo() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare f public.formularios_config; ocupados bigint;
begin
 select * into f from public.formularios_config where id=new.formulario_id for update;
 if not found or f.estado <> 'abierto' or f.archivado then raise exception 'Las inscripciones están cerradas.'; end if;
 if f.fecha_cierre is not null and clock_timestamp() >= f.fecha_cierre then raise exception 'El plazo de inscripción ya finalizó.'; end if;
 new.en_espera := false;
 if f.cupo_maximo is not null then
  select count(*) into ocupados from public.formularios_respuestas where formulario_id=f.id and en_espera=false;
  if ocupados >= f.cupo_maximo then
   if not f.lista_espera then raise exception 'Cupos agotados.'; end if;
   new.en_espera := true;
  end if;
 end if;
 return new;
end; $$;
create trigger amp_reserva_cupo before insert on public.formularios_respuestas for each row execute function public.amp_reservar_cupo();
create or replace function public.amp_encolar_confirmacion() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
 if nullif(btrim(new.datos->>'email'),'') is not null then
  insert into public.amp_correos(respuesta_id,formulario_id) values(new.id,new.formulario_id)
  on conflict (respuesta_id) do update set estado='pendiente',enviado_at=null;
 end if;
 return new;
end; $$;
create trigger amp_correo_inscripcion after insert on public.formularios_respuestas for each row execute function public.amp_encolar_confirmacion();
create trigger amp_correo_confirmado after update of en_espera on public.formularios_respuestas for each row when(old.en_espera=true and new.en_espera=false) execute function public.amp_encolar_confirmacion();
create or replace function public.amp_confirmar_espera(respuesta_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare fid uuid; f public.formularios_config; ocupados bigint;
begin
 select formulario_id into fid from public.formularios_respuestas where id=respuesta_id;
 select * into f from public.formularios_config where id=fid for update;
 if not found or f.archivado then raise exception 'Evento archivado o no encontrado.'; end if;
 if f.cupo_maximo is not null then
  select count(*) into ocupados from public.formularios_respuestas where formulario_id=f.id and en_espera=false;
  if ocupados >= f.cupo_maximo then raise exception 'No hay cupos libres para confirmar.'; end if;
 end if;
 update public.formularios_respuestas set en_espera=false where id=respuesta_id and en_espera=true;
end; $$;
create or replace function public.amp_cerrar_campana70(mecanica_elegida text, ganadores jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
 if mecanica_elegida not in ('ventas','antiguedad') or jsonb_array_length(ganadores)<1 then raise exception 'Resultados inválidos.'; end if;
 perform pg_advisory_xact_lock(hashtext('amp_70_' || mecanica_elegida));
 if exists(select 1 from public.campana70_ganadores where mecanica=mecanica_elegida) then raise exception 'Esta mecánica ya tiene un cierre registrado.'; end if;
 insert into public.campana70_ganadores(mecanica,puesto,nombre,detalle)
 select mecanica_elegida, (g->>'puesto')::integer, g->>'nombre',g->'detalle' from jsonb_array_elements(ganadores) g;
 insert into public.amp_actas(campana,criterio,resultados) values('70 años',mecanica_elegida,ganadores);
end; $$;
revoke execute on function public.amp_reservar_cupo(),public.amp_encolar_confirmacion(),public.amp_confirmar_espera(uuid),public.amp_cerrar_campana70(text,jsonb) from public,anon,authenticated;
grant execute on function public.amp_reservar_cupo(),public.amp_encolar_confirmacion(),public.amp_confirmar_espera(uuid),public.amp_cerrar_campana70(text,jsonb) to service_role;
commit;
