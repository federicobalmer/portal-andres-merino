create table public.desafios_internos (
  id text primary key,
  ficha jsonb not null check (jsonb_typeof(ficha) = 'object'),
  clave_vendedores uuid not null default gen_random_uuid(),
  clave_jurado uuid not null default gen_random_uuid(),
  check (clave_vendedores <> clave_jurado)
);

create table public.desafios_propuestas (
  id integer generated always as identity primary key,
  desafio text not null references public.desafios_internos(id),
  envio uuid not null,
  nombre varchar(120) not null check (length(trim(nombre)) > 0),
  sucursal varchar(100) not null check (length(trim(sucursal)) > 0),
  respuestas jsonb not null check (jsonb_typeof(respuestas) = 'array' and jsonb_array_length(respuestas) = 8),
  creada_at timestamptz not null default now(),
  puntos smallint[],
  total smallint generated always as (puntos[1] + puntos[2] + puntos[3] + puntos[4] + puntos[5]) stored,
  observacion varchar(2000) not null default '',
  revision integer not null default 0,
  unique (desafio, envio),
  check ((puntos is null and revision = 0) or (puntos is not null and revision > 0)),
  check (puntos is null or (
    array_ndims(puntos) = 1 and array_lower(puntos, 1) = 1 and cardinality(puntos) = 5
    and array_position(puntos, null) is null
    and puntos[1] between 0 and 30 and puntos[2] between 0 and 25
    and puntos[3] between 0 and 20 and puntos[4] between 0 and 15 and puntos[5] between 0 and 10
  ))
);

alter table public.desafios_internos enable row level security;
alter table public.desafios_propuestas enable row level security;
revoke all on public.desafios_internos, public.desafios_propuestas from public, anon, authenticated;
revoke all on sequence public.desafios_propuestas_id_seq from public, anon, authenticated;
grant select, insert on public.desafios_internos to service_role;
grant select, insert, update on public.desafios_propuestas to service_role;
grant usage on sequence public.desafios_propuestas_id_seq to service_role;
