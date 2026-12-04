-- Una participación por nombre completo dentro de cada desafío, incluso con envíos simultáneos.
create function public.desafio_normalizar_nombre(p_nombre text)
returns text language sql immutable strict parallel safe set search_path = '' as $$
  select lower(translate(btrim(regexp_replace(normalize(p_nombre, NFKC), '[[:space:]]+', ' ', 'g')),
                         'ÁÉÍÓÚÜáéíóúü', 'AEIOUUaeiouu'));
$$;

create unique index desafios_propuestas_nombre_unico
  on public.desafios_propuestas (desafio, public.desafio_normalizar_nombre(nombre));

create function public.desafio_nombre_registrado(p_desafio text, p_nombre text)
returns boolean language sql stable strict security invoker set search_path = '' as $$
  select exists (
    select 1 from public.desafios_propuestas
    where desafio = p_desafio
      and public.desafio_normalizar_nombre(nombre) = public.desafio_normalizar_nombre(p_nombre)
  );
$$;

-- Primer instante en que se dejan de aceptar propuestas. El jurado puede seguir evaluando.
alter table public.desafios_internos add column cierre_at timestamptz;

create function public.desafio_comprobar_plazo()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if exists (select 1 from public.desafios_internos where id = new.desafio and cierre_at <= clock_timestamp()) then
    raise exception using errcode = 'P0D01', message = 'El plazo para enviar propuestas terminó.';
  end if;
  return new;
end;
$$;

create trigger desafios_propuestas_plazo before insert on public.desafios_propuestas
  for each row execute function public.desafio_comprobar_plazo();

revoke all on function public.desafio_normalizar_nombre(text), public.desafio_nombre_registrado(text, text),
  public.desafio_comprobar_plazo() from public, anon, authenticated;
grant execute on function public.desafio_normalizar_nombre(text), public.desafio_nombre_registrado(text, text),
  public.desafio_comprobar_plazo() to service_role;
