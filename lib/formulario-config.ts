import 'server-only'
import { cache } from 'react'
import { supabase } from '@/lib/supabase'

// Deduplica metadata y página dentro de la misma solicitud; nunca sirve estados viejos.
export const leerConfiguracionPublica = cache(async (slug: string) => {
  const { data, error } = await supabase.from('formularios_config')
    .select('*,inscripciones:formularios_respuestas(count)').eq('inscripciones.en_espera', false)
    .eq('slug', slug.trim().toLowerCase()).abortSignal(AbortSignal.timeout(8000)).maybeSingle()
  if (error) throw new Error('No se pudo consultar el evento.')
  return data
})
