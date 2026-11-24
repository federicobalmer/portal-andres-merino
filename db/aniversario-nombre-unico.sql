-- Referencia de la migración remota amp_aniversario_nombre_apellido_unico.
-- Sólo aplica a esta invitación; no modifica ni elimina inscripciones existentes.
do $migration$
declare
  evento uuid;
begin
  select id into strict evento from public.formularios_config
  where fecha_evento = '2026-11-19' and titulo = 'Aniversario de Andrés Merino';

  execute format($index$
    create unique index if not exists amp_aniversario_nombre_apellido_unico
    on public.formularios_respuestas (
      translate(lower(btrim(regexp_replace(datos->>'nombre', '[[:space:]]+', ' ', 'g'))), 'áéíóúü', 'aeiouu'),
      translate(lower(btrim(regexp_replace(datos->>'apellido', '[[:space:]]+', ' ', 'g'))), 'áéíóúü', 'aeiouu')
    ) where formulario_id = %L::uuid
  $index$, evento);
end;
$migration$;
