'use server'
import { unstable_noStore as noStore } from 'next/cache'
import { supabase } from '@/lib/supabase'
import { Resend } from 'resend'
import { eventoVigenteEnCartelera, type Formulario } from '@/lib/formularios-tipos'
import { exigirAdmin } from '@/lib/admin-session'
import { escaparHTML } from '@/lib/exportaciones'
import { leerPaginas } from '@/lib/paginacion'
import { configuracionCorreo, enviarConfirmacionInscripcion } from '@/lib/email-confirmacion'

function plantilla(titulo: string, cuerpo: string) {
  const html = escaparHTML(cuerpo).replace(/\n/g, '<br>')
  return `<!DOCTYPE html><html><body style="margin:0;background:#f1f1f4;padding:24px;font-family:Arial,sans-serif">
    <table align="center" width="100%" style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden">
      <tr><td style="background:linear-gradient(160deg,#1F3855,#294A6F);padding:28px 24px;text-align:center">
        <h1 style="color:#fff;margin:0;font-size:20px">${escaparHTML(titulo)}</h1>
      </td></tr>
      <tr><td style="padding:28px 24px;color:#333;font-size:15px;line-height:1.6">${html}</td></tr>
      <tr><td style="padding:18px 24px;background:#f8f8fb;color:#999;font-size:12px;text-align:center">
        Andrés Merino · Este mail fue enviado porque te inscribiste a uno de nuestros eventos.
      </td></tr>
    </table></body></html>`
}

// Envía una novedad a todos los inscriptos (con email) de un formulario
export async function enviarNovedadInscriptos(formularioId: string, asunto: string, mensaje: string) {
  await exigirAdmin()
  noStore()
  const config = configuracionCorreo()
  if (!config) return { error: 'Falta configurar Resend y el remitente del Portal.' }
  if (!asunto.trim() || !mensaje.trim()) return { error: 'Completá el asunto y el mensaje.' }

  const { data: form } = await supabase
    .from('formularios_config').select('titulo').eq('id', formularioId).single()

  const data = await leerPaginas((desde, hasta) => supabase.from('formularios_respuestas').select('id,datos').eq('formulario_id', formularioId).order('id').range(desde, hasta))

  const emails = Array.from(new Set(
    (data ?? [])
      .map(r => (r.datos as Record<string, unknown>)?.email)
      .filter((e): e is string => typeof e === 'string' && e.includes('@'))
      .map(e => e.trim().toLowerCase())
  ))
  if (!emails.length) return { error: 'No hay inscriptos con email para notificar.' }

  const resend = new Resend(config.apiKey)
  const html = plantilla(form?.titulo || asunto, mensaje)

  // El destinatario principal cuenta dentro del límite de 50.
  let enviados = 0
  for (let i = 0; i < emails.length; i += 49) {
    const lote = emails.slice(i, i + 49)
    const { error: errEnvio } = await resend.emails.send({
      from: config.from,
      to: config.from,
      bcc: lote,
      subject: asunto,
      html,
      text: mensaje,
    })
    if (errEnvio) return { error: `Error al enviar: ${errEnvio.message}`, enviados }
    enviados += lote.length
  }

  return { success: true, enviados }
}

export async function estadoCorreosFormulario(formularioId: string) {
  await exigirAdmin()
  noStore()
  const [cola, salieron] = await Promise.all(['pendiente', 'enviado'].map(estado =>
    supabase.from('amp_correos').select('respuesta_id', { count: 'exact', head: true }).eq('formulario_id', formularioId).eq('estado', estado)
  ))
  if (cola.error || salieron.error) return { error: 'No se pudo consultar el estado del correo.' }
  return { pendientes: cola.count ?? 0, enviados: salieron.count ?? 0, configurado: Boolean(configuracionCorreo()) }
}
export async function reintentarCorreosFormulario(formularioId: string) {
  await exigirAdmin()
  if (!configuracionCorreo()) return { error: 'Falta configurar RESEND_API_KEY y EMAIL_FROM en Vercel.' }
  const { data: form } = await supabase.from('formularios_config').select('*').eq('id', formularioId).single()
  if (!form) return { error: 'Evento no encontrado.' }
  if (form.archivado || !eventoVigenteEnCartelera(form.fecha_evento, form.hora_evento)) return { error: 'No se reenvían confirmaciones de eventos pasados o archivados.' }
  const { data: pendientes, error } = await supabase.from('amp_correos').select('respuesta_id').eq('formulario_id', formularioId).eq('estado', 'pendiente').order('creado_at').limit(20)
  if (error) return { error: 'No se pudieron consultar correos pendientes.' }
  let enviados = 0
  for (const p of pendientes ?? []) {
    const { data: r } = await supabase.from('formularios_respuestas').select('datos,en_espera').eq('id', p.respuesta_id).single()
    if (r?.datos?.email && (await enviarConfirmacionInscripcion(form as Formulario, r.datos.email, r.en_espera, p.respuesta_id)).success) enviados++
  }
  return { success: true, enviados }
}
