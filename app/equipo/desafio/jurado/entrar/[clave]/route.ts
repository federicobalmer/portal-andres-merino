import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { claveValida, cookieDesafio } from '@/lib/desafio-interno'
import { RUTA_DESAFIO } from '@/lib/desafio-tecnico'

const TREINTA_DIAS = 30 * 24 * 60 * 60

// Enlace directo del jurado: abre la evaluación sin escribir el código. La clave viaja en el enlace,
// así que sólo entra quien lo recibe; la vista del jurado sigue cerrada para quien no lo tiene.
export async function GET(_req: Request, { params }: { params: Promise<{ clave: string }> }) {
  const clave = (await params).clave.trim().toLowerCase()
  if (await claveValida('jurado', clave)) {
    ;(await cookies()).set(cookieDesafio('jurado'), clave, {
      path: RUTA_DESAFIO, httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: TREINTA_DIAS,
    })
  }
  redirect(RUTA_DESAFIO + '/jurado')
}
