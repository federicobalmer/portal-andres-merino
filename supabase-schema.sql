-- =============================================
-- CAJA DE SORTEOS — Andrés Merino / Mundial 2026
-- Ejecutar en Supabase > SQL Editor
-- =============================================

-- Módulo 1: Vendedores
create table if not exists sorteo_ventas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  sucursal text not null,
  nro_comprobante text not null,
  monto numeric not null,
  partido text not null,
  resultado text not null,
  creado_at timestamptz default now(),
  unique(nro_comprobante)
);

-- Módulo 2: Personal interno
create table if not exists sorteo_interno (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  area text not null,
  partido text not null,
  resultado text not null,
  creado_at timestamptz default now(),
  unique(nombre, partido)
);

-- Módulo 3: Estudiantes UM
create table if not exists sorteo_charla (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  apellido text not null,
  dni text not null,
  email text not null,
  respuestas_correctas boolean default false,
  creado_at timestamptz default now(),
  unique(dni)
);

-- Partidos con sus horarios de inicio (UTC-3 Argentina = UTC+0 en la DB)
create table if not exists partidos (
  id text primary key,
  descripcion text,
  inicio timestamptz not null
);

insert into partidos (id, descripcion, inicio) values
  ('16-jun', 'Argentina - Partido 1', '2026-06-16 21:00:00+00'),
  ('22-jun', 'Argentina - Partido 2', '2026-06-22 21:00:00+00'),
  ('27-jun', 'Argentina - Partido 3', '2026-06-27 21:00:00+00')
on conflict (id) do nothing;

-- Row Level Security: solo el service key (server-side) puede escribir
alter table sorteo_ventas enable row level security;
alter table sorteo_interno enable row level security;
alter table sorteo_charla enable row level security;
alter table partidos enable row level security;

-- Permitir lectura pública de partidos (para validación de horario)
create policy "partidos_public_read" on partidos for select using (true);

-- Las demás tablas: acceso solo desde service key (bypass RLS)
-- El service key en el servidor ignora RLS automáticamente
