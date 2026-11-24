'use server'
import { supabase } from '@/lib/supabase'

export async function obtenerEstadoPartidos() {
  const { data } = await supabase.from('partidos').select('id, descripcion, inicio')
  const ahora = new Date()
  return (data ?? []).map(p => ({
    id: p.id,
    descripcion: p.descripcion,
    bloqueado: ahora >= new Date(p.inicio),
    inicio: p.inicio,
  }))
}
