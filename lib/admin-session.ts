import 'server-only'
import { cookies } from 'next/headers'
import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto'
const COOKIE = 'amp_admin'
const MAX_AGE = 8 * 60 * 60
function firma(valor: string) {
  const password = process.env.ADMIN_PASSWORD
  if (!password) throw new Error('El acceso administrativo no está configurado.')
  return createHmac('sha256', password + '\0' + process.env.ADMIN_EMAIL).update(valor).digest('base64url')
}
export async function crearSesionAdmin() {
  const valor = `${Date.now() + MAX_AGE * 1000}.${randomBytes(16).toString('hex')}`
  ;(await cookies()).set(COOKIE, `${valor}.${firma(valor)}`, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: MAX_AGE })
}
export async function haySesionAdmin() {
  try {
    const [vence, nonce, recibida] = ((await cookies()).get(COOKIE)?.value ?? '').split('.')
    if (!vence || !nonce || !recibida || !Number.isFinite(Number(vence)) || Number(vence) <= Date.now()) return false
    const esperado = Buffer.from(firma(`${vence}.${nonce}`)), recibido = Buffer.from(recibida)
    return esperado.length === recibido.length && timingSafeEqual(esperado, recibido)
  } catch { return false }
}
export async function exigirAdmin() {
  if (!await haySesionAdmin()) throw new Error('La sesión venció. Volvé a ingresar al administrador.')
}
export async function eliminarSesionAdmin() { (await cookies()).delete(COOKIE) }
