'use server'
import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { claveValida, configuracionConAcceso, cookieDesafio, tieneAccesoDesafio } from '@/lib/desafio-interno'
import { ID_DESAFIO, RUTA_DESAFIO, leerEvaluacion, leerPropuesta, nombreCompletoValido, plazoTerminado, type RolDesafio } from '@/lib/desafio-tecnico'

const NOMBRE_REGISTRADO = 'Ya recibimos una propuesta con ese nombre y apellido.'
const PLAZO_TERMINADO = 'Terminó el plazo para enviar propuestas.'
const ACCESO_VENDEDORES = 'Volvé a ingresar con la invitación de vendedores.'

export async function ingresarDesafio(rol: RolDesafio, clave: string) {
  if ((rol !== 'vendedores' && rol !== 'jurado') || typeof clave !== 'string' || !await claveValida(rol, clave.trim())) {
    return { error: 'La invitación no es válida para este acceso.' }
  }
  ;(await cookies()).set(cookieDesafio(rol), clave.trim().toLowerCase(), {
    path: RUTA_DESAFIO, httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 8 * 60 * 60,
  })
  return { ok: true } as const
}

export async function salirDesafio(rol: RolDesafio) {
  if (rol !== 'jurado' && rol !== 'vendedores') throw new Error('Acceso no válido.')
  ;(await cookies()).set(cookieDesafio(rol), '', { path: RUTA_DESAFIO, maxAge: 0, httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' })
  redirect(rol === 'jurado' ? RUTA_DESAFIO + '/jurado' : RUTA_DESAFIO)
}

export async function comprobarParticipacion(nombre: string) {
  const config = await configuracionConAcceso('vendedores')
  if (!config) return { error: ACCESO_VENDEDORES }
  if (!nombreCompletoValido(nombre)) return { error: 'Escribí tu nombre y apellido.' }
  if (plazoTerminado(config.cierre_at)) return { error: PLAZO_TERMINADO }
  const { data, error } = await supabase.rpc('desafio_nombre_registrado', { p_desafio: ID_DESAFIO, p_nombre: nombre })
  if (error || typeof data !== 'boolean') return { error: 'No se pudo verificar tu participación. Volvé a intentarlo.' }
  return data ? { error: NOMBRE_REGISTRADO } : { ok: true } as const
}

export async function enviarPropuesta(datos: FormData) {
  if (!await tieneAccesoDesafio('vendedores')) return { error: ACCESO_VENDEDORES }
  const propuesta = leerPropuesta(datos)
  if (!propuesta.valor) return { error: propuesta.error }
  const { data, error } = await supabase.from('desafios_propuestas')
    .insert({ desafio: ID_DESAFIO, ...propuesta.valor }).select('id').single()
  if (!error && data) return { numero: Number(data.id) }
  if (error?.code === '23505' || error?.code === 'P0D01') {
    const existente = await supabase.from('desafios_propuestas').select('id')
      .eq('desafio', ID_DESAFIO).eq('envio', propuesta.valor.envio).maybeSingle()
    if (existente.data) return { numero: Number(existente.data.id) }
    if (!existente.error) return { error: error.code === '23505' ? NOMBRE_REGISTRADO : PLAZO_TERMINADO }
  }
  return { error: 'No se pudo confirmar el envío. Podés volver a intentarlo.' }
}

export async function guardarEvaluacion(id: number, revision: number, datos: FormData) {
  if (!await tieneAccesoDesafio('jurado')) return { error: 'Volvé a ingresar con la invitación del jurado.' }
  if (!Number.isSafeInteger(id) || id < 1 || !Number.isSafeInteger(revision) || revision < 0) return { error: 'Propuesta no válida.' }
  const evaluacion = leerEvaluacion(datos)
  if (!evaluacion.valor) return { error: evaluacion.error }
  const { data, error } = await supabase.from('desafios_propuestas')
    .update({ ...evaluacion.valor, revision: revision + 1 })
    .eq('desafio', ID_DESAFIO).eq('id', id).eq('revision', revision).select('id').maybeSingle()
  if (error) return { error: 'No se pudo guardar la evaluación. Volvé a intentarlo.' }
  if (!data) return { error: 'La propuesta cambió. Recargala para ver la última evaluación antes de guardar.' }
  revalidatePath(RUTA_DESAFIO + '/jurado')
  revalidatePath('/admin/desafio')
  return { ok: true } as const
}
