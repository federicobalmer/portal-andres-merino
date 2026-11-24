'use server'
import { unstable_noStore as noStore } from 'next/cache'
import { supabase } from '@/lib/supabase'
import { exigirAdmin } from '@/lib/admin-session'

async function contar(tabla: string, col?: string, val?: string) {
  let q = supabase.from(tabla).select('id', { count: 'exact', head: true })
  if (col) q = q.eq(col, val as string) as typeof q
  const { count, error } = await q
  if (error) throw new Error('No se pudo cargar el resumen. Los datos anteriores se conservan.')
  return count ?? 0
}

export async function obtenerResumenDashboard() {
  await exigirAdmin()
  noStore()
  const [
    formTotal, formAbiertos, inscriptosForm,
  ] = await Promise.all([
    contar('formularios_config'),
    contar('formularios_config', 'estado', 'abierto'),
    contar('formularios_respuestas'),
  ])

  return {
    formTotal, formAbiertos, inscriptosForm,
  }
}
