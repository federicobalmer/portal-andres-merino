import 'server-only'
import { Resend } from 'resend'
import { supabase } from './supabase'
import { escaparHTML } from './exportaciones'
import { formatearFechaEvento, type Formulario } from './formularios-tipos'

export function configuracionCorreo() {
  const apiKey = process.env.RESEND_API_KEY?.trim()
  const from = process.env.EMAIL_FROM?.trim()
  return apiKey && from ? { apiKey, from } : null
}

export async function enviarConfirmacionInscripcion(form: Formulario, email: string, enEspera: boolean, respuestaId: string) {
  const config = configuracionCorreo()
  if (!config || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { skipped: true }
  const { data: correo } = await supabase.from('amp_correos').select('estado,intentos').eq('respuesta_id', respuestaId).single()
  if (!correo || correo.estado === 'enviado') return { skipped: true }
  const detalles = [form.fecha_evento ? `Fecha: ${formatearFechaEvento(form.fecha_evento)}` : '', form.hora_evento ? `Hora: ${form.hora_evento}` : '', form.lugar_evento ? `Lugar: ${form.lugar_evento}` : ''].filter(Boolean)
  const titulo = enEspera ? 'Registro en lista de espera' : 'Inscripción confirmada'
  const cuerpo = `${enEspera ? 'Quedaste en lista de espera para' : 'Tu inscripción fue confirmada para'} ${form.titulo}.\n\n${detalles.join('\n')}\n\n${enEspera ? 'Te avisaremos si se libera un lugar. Este mensaje no confirma un cupo.' : '¡Te esperamos!'}`
  const resend = new Resend(config.apiKey)
  for (let intento = 0; intento < 3; intento++) {
    try {
      const { error } = await resend.emails.send({ from: config.from, to: email, subject: `${titulo} — ${form.titulo}`, text: cuerpo, html: `<h1>${titulo}</h1><p>${escaparHTML(cuerpo).replace(/\n/g, '<br>')}</p>` }, { idempotencyKey: `inscripcion-${respuestaId}-${enEspera ? 'espera' : 'confirmada'}` })
      if (error) throw new Error('Proveedor no disponible')
      const { error: errorRegistro } = await supabase.from('amp_correos').update({ estado: 'enviado', intentos: Number(correo.intentos) + intento + 1, enviado_at: new Date().toISOString(), ultimo_error: null }).eq('respuesta_id', respuestaId)
      if (errorRegistro) return { error: 'Correo enviado; no se pudo registrar su estado.' }
      return { success: true }
    } catch {
      await supabase.from('amp_correos').update({ intentos: Number(correo.intentos) + intento + 1, ultimo_error: 'No se pudo entregar el correo.' }).eq('respuesta_id', respuestaId).eq('estado', 'pendiente')
    }
  }
  return { error: 'El correo quedó pendiente de reintento.' }
}
