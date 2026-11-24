begin;
create or replace function public.amp_estadisticas_ventas() returns jsonb
language sql stable security invoker set search_path='' as $$
with base as (
 select *, translate(lower(regexp_replace(btrim(nombre),'[[:space:]]+',' ','g')),'áéíóúäëïöüàèìòùâêîôûãõñç','aeiouaeiouaeiouaeiouaonc') as n,
 translate(lower(regexp_replace(btrim(sucursal),'[[:space:]]+',' ','g')),'áéíóúäëïöüàèìòùâêîôûãõñç','aeiouaeiouaeiouaeiouaonc') as s
 from public.sorteo_ventas
), claves as (
 select *,split_part(n,' ',1)||'|'||case when strpos(n,' ')=0 then '' else regexp_replace(n,'^.* ','') end||'|'||s as clave from base
), ranking as (
 select (array_agg(nombre order by creado_at,id))[1] as nombre,(array_agg(sucursal order by creado_at,id))[1] as sucursal,count(*) as ventas,sum(monto) as monto from claves group by clave
), dias as (
 select nombre,sucursal,to_char((creado_at at time zone 'America/Argentina/Mendoza')::date,'YYYY-MM-DD')||'T12:00:00-03:00' as creado_at,count(*) as cantidad
 from base group by nombre,sucursal,(creado_at at time zone 'America/Argentina/Mendoza')::date
)
select jsonb_build_object('total',coalesce((select sum(monto) from base),0),'ranking',coalesce((select jsonb_agg(to_jsonb(r) order by monto desc,nombre) from ranking r),'[]'::jsonb),'registros',coalesce((select jsonb_agg(to_jsonb(d) order by creado_at,nombre) from dias d),'[]'::jsonb));
$$;
create or replace function public.amp_resultados_oficiales(resultados jsonb) returns void
language plpgsql security invoker set search_path='' as $$
declare r jsonb;
begin
 if jsonb_typeof(resultados)<>'array' or jsonb_array_length(resultados)<>3 or (select count(distinct x->>'id') from jsonb_array_elements(resultados) x)<>3 then raise exception 'Completá los tres marcadores.'; end if;
 for r in select * from jsonb_array_elements(resultados) loop
  if r->>'id' not in ('16-jun','22-jun','27-jun') or jsonb_typeof(r->'res_arg')<>'number' or jsonb_typeof(r->'res_riv')<>'number' or (r->>'res_arg')::numeric not between 0 and 99 or (r->>'res_riv')::numeric not between 0 and 99 or (r->>'res_arg')::numeric<>trunc((r->>'res_arg')::numeric) or (r->>'res_riv')::numeric<>trunc((r->>'res_riv')::numeric) then raise exception 'Marcador inválido.'; end if;
  update public.partidos set res_arg=(r->>'res_arg')::integer,res_riv=(r->>'res_riv')::integer where id=r->>'id';
  if not found then raise exception 'Partido no encontrado.'; end if;
 end loop;
end; $$;
create or replace function public.amp_proteger_campana70() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtext('amp_70_'||tg_argv[0]));
 if exists(select 1 from public.campana70_ganadores where mecanica=tg_argv[0]) then raise exception 'Esta mecánica está cerrada. Se conservan sus datos históricos.'; end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end; $$;
create trigger amp_70_ventas_archivo before insert or update or delete on public.campana70_vendedores for each row execute function public.amp_proteger_campana70('ventas');
create trigger amp_70_antiguedad_archivo before insert or update or delete on public.campana70_antiguedad for each row execute function public.amp_proteger_campana70('antiguedad');
revoke execute on function public.amp_estadisticas_ventas(),public.amp_resultados_oficiales(jsonb),public.amp_proteger_campana70() from public,anon,authenticated;
grant execute on function public.amp_estadisticas_ventas(),public.amp_resultados_oficiales(jsonb),public.amp_proteger_campana70() to service_role;
commit;
