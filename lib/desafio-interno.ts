import 'server-only'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { timingSafeEqual } from 'node:crypto'
import { haySesionAdmin } from './admin-session'
import { ID_DESAFIO, esUUID, type FichaDesafio, type RolDesafio } from './desafio-tecnico'
import { supabase } from './supabase'

export const BUCKET_DESAFIO = 'desafios-internos'
export const cookieDesafio = (rol: RolDesafio) => 'amp_desafio_' + rol

// Se comparte sólo dentro de la solicitud. Las claves nunca se pasan al formulario ni al jurado.
export const configuracionDesafio = cache(async () => {
  const { data, error } = await supabase.from('desafios_internos')
    .select('ficha,clave_vendedores,clave_jurado,cierre_at').eq('id', ID_DESAFIO).single()
  if (error || !data) throw new Error('No se pudo consultar el desafío.')
  return data as { ficha: FichaDesafio; clave_vendedores: string; clave_jurado: string; cierre_at: string | null }
})

function coincideClave(config: Awaited<ReturnType<typeof configuracionDesafio>>, rol: RolDesafio, clave: string) {
  const esperada = rol === 'vendedores' ? config.clave_vendedores : config.clave_jurado
  return esUUID(esperada) && timingSafeEqual(Buffer.from(clave.toLowerCase()), Buffer.from(esperada.toLowerCase()))
}

export async function claveValida(rol: RolDesafio, clave: string) {
  return esUUID(clave) && coincideClave(await configuracionDesafio(), rol, clave)
}

export async function configuracionConAcceso(...roles: RolDesafio[]) {
  const sesion = await cookies()
  const invitaciones = roles.flatMap(rol => {
    const clave = sesion.get(cookieDesafio(rol))?.value
    return esUUID(clave) ? [{ rol, clave }] : []
  })
  const admin = roles.includes('jurado') && await haySesionAdmin()
  if (!admin && !invitaciones.length) return null
  const config = await configuracionDesafio()
  return admin || invitaciones.some(({ rol, clave }) => coincideClave(config, rol, clave)) ? config : null
}

export async function tieneAccesoDesafio(rol: RolDesafio) {
  return Boolean(await configuracionConAcceso(rol))
}
