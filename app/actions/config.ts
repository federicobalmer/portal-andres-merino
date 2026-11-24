'use server'
import { unstable_noStore as noStore } from 'next/cache'
import { supabase } from '@/lib/supabase'
import { exigirAdmin } from '@/lib/admin-session'

export type Premio = { emoji: string; puesto: string; nombre: string }

export async function obtenerPremiosCharla(): Promise<Premio[]> {
  noStore()
  const { data } = await supabase.from('app_config').select('valor').eq('id', 'premios_charla').abortSignal(AbortSignal.timeout(8000)).single()
  return (data?.valor as Premio[]) ?? []
}

export async function guardarPremiosCharla(premios: Premio[]) {
  await exigirAdmin()
  noStore()
  const { data: archivo } = await supabase.from('app_config').select('valor').eq('id', 'archivo_mundial_abierto').maybeSingle()
  if (archivo?.valor !== true) return { error: 'Reabrí el archivo antes de modificar los premios históricos.' }
  if (!Array.isArray(premios) || premios.length > 100 || premios.some(p => !p.nombre?.trim() || !p.puesto?.trim())) return { error: 'Completá el nombre y puesto de cada premio.' }
  const { error } = await supabase.from('app_config').upsert({ id: 'premios_charla', valor: premios })
  if (error) return { error: 'No se pudieron guardar los premios.' }
  return { success: true }
}
