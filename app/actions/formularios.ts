'use server'
import { unstable_noStore as noStore, revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { supabase } from '@/lib/supabase'
import type { Formulario } from '@/lib/formularios-tipos'
import { fechaCierreUTC, eventoVigenteEnCartelera } from '@/lib/formularios-tipos'
import { exigirAdmin } from '@/lib/admin-session'
import { validarDatosFormulario, validarCamposFormulario, errorHorarioFormulario, estadoInscripcion } from '@/lib/formulario-validacion'
import { leerPaginas } from '@/lib/paginacion'
import { leerConfiguracionPublica } from '@/lib/formulario-config'

const escaparLike = (s: string) => s.trim().replace(/[%_\\]/g, '\\$&')

// ── Público ──
async function cargarFormularioPublico(slug: string) {
  const data = await leerConfiguracionPublica(slug)
  if (!data) return { error: 'Este formulario no existe.', noExiste: true }
  const estado = estadoInscripcion(data as Formulario, data.inscripciones?.[0]?.count ?? 0)
  if (estado.tipo !== 'abierto' && estado.tipo !== 'espera') {
    const conCodigo = Boolean(data.codigo_acceso)
    return {
      error: estado.tipo === 'completo' ? estado.etiqueta : estado.mensaje,
      estado: estado.etiqueta, detalle: estado.mensaje,
      titulo: conCodigo ? 'Evento privado' : String(data.titulo),
      fecha: conCodigo ? null : data.fecha_evento as string | null,
      hora: conCodigo ? null : data.hora_evento as string | null,
      lugar: conCodigo ? null : data.lugar_evento as string | null,
      privado: conCodigo || data.mostrar_en_cartelera === false,
    }
  }
  return { data, enEspera: estado.tipo === 'espera' }
}

// No serializar el código, el cupo ni el conteo interno en la pantalla pública.
function datosPublicos(f: Formulario): Formulario {
  return {
    id: f.id, titulo: f.titulo, descripcion: f.descripcion, slug: f.slug,
    campos: f.campos, campos_custom: f.campos_custom, email_opcional: f.email_opcional,
    estado: f.estado, mostrar_en_cartelera: f.codigo_acceso ? false : f.mostrar_en_cartelera,
    fecha_evento: f.fecha_evento, hora_evento: f.hora_evento, lugar_evento: f.lugar_evento,
  }
}

export async function obtenerFormularioPorSlug(slug: string) {
  noStore()
  const res = await cargarFormularioPublico(slug)
  if ('error' in res) return res
  // Si el evento tiene código, no exponemos los campos hasta validar
  if (res.data.codigo_acceso) {
    return { requiereCodigo: true, titulo: res.data.titulo as string, descripcion: res.data.descripcion as string | null }
  }
  return { formulario: datosPublicos(res.data as Formulario), enEspera: res.enEspera }
}

// Valida el código de acceso y, si coincide, devuelve el formulario completo
export async function validarCodigoFormulario(slug: string, codigo: string) {
  noStore()
  const res = await cargarFormularioPublico(slug)
  if ('error' in res) return { error: res.error }
  const esperado = String(res.data.codigo_acceso ?? '').trim().toLowerCase()
  if (esperado && esperado !== codigo.trim().toLowerCase()) {
    return { error: 'Código incorrecto.' }
  }
  return { formulario: datosPublicos(res.data as Formulario), enEspera: res.enEspera }
}

export async function registrarFormulario(formularioId: string, datos: Record<string, string>, codigo?: string) {
  const res = await guardarInscripcion(formularioId, datos, codigo, false)
  if (!res.success) return { error: res.error }
  return { success: true, enEspera: res.enEspera }
}

export async function agregarInscriptoFormulario(formularioId: string, datos: Record<string, string>) {
  try { await exigirAdmin() }
  catch { return { error: 'La sesión venció. Volvé a ingresar al administrador.' } }
  return guardarInscripcion(formularioId, datos, undefined, true)
}

async function guardarInscripcion(formularioId: string, datos: Record<string, string>, codigo: string | undefined, desdeAdmin: boolean) {
  try {
    const { data: form, error: e1 } = await supabase
      .from('formularios_config').select('*').eq('id', formularioId).single()
    if (e1 || !form) return { error: 'Formulario no encontrado.' }
    if (form.estado !== 'abierto' || form.archivado) return { error: 'Las inscripciones están cerradas.' }
    // Código de acceso (si el evento lo exige)
    if (!desdeAdmin && form.codigo_acceso) {
      const esperado = String(form.codigo_acceso).trim().toLowerCase()
      if (esperado !== String(codigo ?? '').trim().toLowerCase()) {
        return { error: 'Código de acceso incorrecto.' }
      }
    }
    const errorHorario = errorHorarioFormulario(form)
    if (errorHorario) return { error: errorHorario }
    const validacion = validarDatosFormulario(form as Formulario, datos)
    if (validacion.error || !validacion.datos) return { error: validacion.error }
    datos = validacion.datos

    // Un email por persona: si el formulario pide email, rechazar duplicados
    const email = datos.email ?? ''
    if (email) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Ingresá un email válido.' }
      const { data: dup, error: errorDuplicado } = await supabase
        .from('formularios_respuestas')
        .select('id')
        .eq('formulario_id', formularioId)
        .eq('datos->>email', email)
        .limit(1)
      if (errorDuplicado) return { error: 'No pudimos verificar la inscripción. Volvé a intentar.' }
      if (dup && dup.length > 0) return { error: 'Este mail ya está registrado.' }
    }

    // El trigger serializa la reserva de cupo y el cierre con la misma fila del evento.
    const { data: guardado, error } = await supabase.from('formularios_respuestas').insert({
      formulario_id: formularioId,
      datos,
    }).select('id,creado_at,presente,en_espera').single()
    if (error?.code === '23505') return { error: error.message?.includes('amp_aniversario_nombre_apellido_unico')
      ? 'Ya estás inscripto con ese nombre y apellido.'
      : 'Este mail ya está registrado en este evento.' }
    if (error?.code === 'P0001') return { error: /^Cupos agotados\.?$/i.test(error.message) ? 'Cupos completados' : error.message }
    if (error || !guardado) return { error: 'Error al guardar.' }
    const enEspera = Boolean(guardado.en_espera)

    // Mail de confirmación automático (si hay email y Resend configurado, no bloquea)
    if (datos.email) {
      after(async () => {
        try {
          const { enviarConfirmacionInscripcion } = await import('@/lib/email-confirmacion')
          const resultado = await enviarConfirmacionInscripcion(form as Formulario, String(datos.email), enEspera, guardado.id)
          if ('error' in resultado || 'skipped' in resultado) console.error('No se pudo enviar el correo de confirmación de inscripción.')
        } catch { console.error('Falló el envío del correo de confirmación de inscripción.') }
      })
    }

    return { success: true, enEspera, inscripto: { ...guardado, datos } }
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Error inesperado' }
  }
}

// Cartelera pública: formularios abiertos y vigentes, con su estado de cupo
export async function listarCartelera() {
  noStore()
  const { data, error } = await supabase
    .from('formularios_config')
    .select('titulo,slug,estado,fecha_evento,hora_evento,lugar_evento,fecha_apertura,fecha_cierre,cupo_maximo,lista_espera,inscripciones:formularios_respuestas(count)')
    .eq('inscripciones.en_espera', false)
    .eq('estado', 'abierto')
    .eq('archivado', false)
    .not('mostrar_en_cartelera', 'is', false)
    .or('codigo_acceso.is.null,codigo_acceso.eq.""')
    .order('fecha_evento', { ascending: true, nullsFirst: false })
    .abortSignal(AbortSignal.timeout(8000))
  if (error || !data) throw new Error('No se pudo consultar la agenda.')

  const ahora = new Date()
  const visibles = data.filter(f => eventoVigenteEnCartelera(f.fecha_evento, f.hora_evento, ahora))
  return visibles.flatMap(f => {
    const estado = estadoInscripcion(f, f.inscripciones?.[0]?.count ?? 0, ahora)
    if (estado.tipo === 'cerrado' || estado.tipo === 'archivado') return []
    return [{
      titulo: f.titulo, slug: f.slug,
      fecha_evento: f.fecha_evento, hora_evento: f.hora_evento, lugar_evento: f.lugar_evento,
      estado: estado.tipo, etiqueta: estado.etiqueta, limitado: !!f.cupo_maximo,
    }]
  })
}

// ── Admin ──
export async function listarFormularios() {
  await exigirAdmin()
  noStore()
  const data = await leerPaginas((desde, hasta) => supabase.from('formularios_config')
    .select('*,inscripciones:formularios_respuestas(count)').eq('inscripciones.en_espera', false)
    .order('creado_at', { ascending: false }).order('id').range(desde, hasta))
  return { data: data.map(({ inscripciones, ...form }) => ({ ...form, confirmados: inscripciones?.[0]?.count ?? 0 })) as Formulario[] }
}

export async function guardarFormulario(form: Partial<Formulario>) {
  await exigirAdmin()
  noStore()
  const errorCampos = validarCamposFormulario(form)
  if (errorCampos) return { error: errorCampos }
  if (form.cupo_maximo != null && (!Number.isInteger(form.cupo_maximo) || form.cupo_maximo < 1)) return { error: 'El cupo debe ser un entero mayor a cero.' }
  if (form.estado && !['abierto', 'cerrado'].includes(form.estado)) return { error: 'Estado no válido.' }
  if (form.mostrar_en_cartelera != null && typeof form.mostrar_en_cartelera !== 'boolean') return { error: 'Visibilidad no válida.' }
  const payload = {
    titulo: form.titulo?.trim(),
    descripcion: form.descripcion ?? null,
    slug: String(form.slug ?? '').trim().toLowerCase(),
    campos: form.campos ?? [],
    email_opcional: form.email_opcional ?? false,
    campos_custom: form.campos_custom ?? [],
    estado: form.estado ?? 'abierto',
    codigo_acceso: form.codigo_acceso?.trim() || null,
    mostrar_en_cartelera: form.mostrar_en_cartelera ?? true,
    lista_espera: form.lista_espera ?? false,
    cupo_maximo: form.cupo_maximo || null,
    fecha_cierre: fechaCierreUTC(form.fecha_cierre),
    fecha_evento: form.fecha_evento || null,
    hora_evento: form.hora_evento || null,
    lugar_evento: form.lugar_evento || null,
  }

  if (!payload.titulo) return { error: 'El título es obligatorio.' }
  if (!payload.slug) return { error: 'La ruta (slug) es obligatoria.' }
  if (!/^[a-z0-9-]+$/.test(payload.slug)) {
    return { error: 'La ruta solo puede tener letras minúsculas, números y guiones.' }
  }
  if (!payload.campos.length && !(payload.campos_custom as unknown[]).length) {
    return { error: 'Agregá al menos un campo.' }
  }

  // Slug único (case-insensitive)
  const { data: existentes, error: errorRuta } = await supabase
    .from('formularios_config').select('id').ilike('slug', escaparLike(payload.slug))
  if (errorRuta) return { error: 'No se pudo verificar la ruta. Intentá nuevamente.' }
  if (existentes?.some(e => e.id !== form.id)) {
    return { error: 'Esa ruta ya está en uso. Elegí otra.' }
  }

  if (form.id) {
    const { data: actual } = await supabase.from('formularios_config').select('archivado,slug').eq('id', form.id).single()
    if (!actual || actual.archivado) return { error: 'Reabrí el evento archivado antes de editarlo.' }
    if (actual.slug !== payload.slug) return { error: 'El enlace de un evento ya creado no cambia. Duplicalo si necesitás otro enlace.' }
    const { error } = await supabase.from('formularios_config').update(payload).eq('id', form.id)
    if (error?.code === '23505') return { error: 'Esa ruta ya está en uso.' }
    if (error) return { error: 'No se pudo actualizar.' }
  } else {
    const { error } = await supabase.from('formularios_config').insert(payload)
    if (error?.code === '23505') return { error: 'Esa ruta ya está en uso.' }
    if (error) return { error: 'No se pudo crear.' }
  }
  revalidatePath('/')
  revalidatePath('/form/[slug]', 'page')
  return { success: true }
}

export async function duplicarFormulario(id: string) {
  await exigirAdmin()
  noStore()
  const { data: orig } = await supabase.from('formularios_config').select('*').eq('id', id).single()
  if (!orig) return { error: 'Formulario no encontrado.' }

  // Buscar un slug libre
  let slug = `${orig.slug}-copia`
  let n = 1
  while (true) {
    const { data: ex, error: errSlug } = await supabase.from('formularios_config').select('id').ilike('slug', escaparLike(slug)).limit(1)
    if (errSlug) return { error: 'No se pudo comprobar la ruta de la copia.' }
    if (!ex?.length) break
    n++; slug = `${orig.slug}-copia-${n}`
  }

  const { error } = await supabase.from('formularios_config').insert({
    titulo: `${orig.titulo} (copia)`,
    descripcion: orig.descripcion,
    slug,
    campos: orig.campos,
    email_opcional: orig.email_opcional ?? false,
    campos_custom: orig.campos_custom,
    codigo_acceso: orig.codigo_acceso,
    mostrar_en_cartelera: orig.mostrar_en_cartelera ?? true,
    lista_espera: orig.lista_espera,
    estado: 'cerrado', // la copia arranca cerrada para revisarla
    cupo_maximo: orig.cupo_maximo,
    fecha_apertura: orig.fecha_apertura,
    fecha_cierre: orig.fecha_cierre,
    fecha_evento: orig.fecha_evento,
    hora_evento: orig.hora_evento,
    lugar_evento: orig.lugar_evento,
  })
  if (error) return { error: 'No se pudo duplicar.' }
  return { success: true }
}

export async function cambiarEstadoFormulario(id: string, estado: 'abierto' | 'cerrado') {
  await exigirAdmin()
  noStore()
  if (!['abierto', 'cerrado'].includes(estado)) return { error: 'Estado no válido.' }
  const { data: actual } = await supabase.from('formularios_config').select('archivado').eq('id', id).single()
  if (!actual || actual.archivado) return { error: 'Reabrí primero el evento archivado.' }
  const { error } = await supabase.from('formularios_config').update({ estado }).eq('id', id)
  if (error) return { error: 'No se pudo cambiar el estado.' }
  revalidatePath('/')
  return { success: true }
}

export async function borrarFormulario(id: string) {
  await exigirAdmin()
  noStore()
  const { error } = await supabase.from('formularios_config').update({ archivado: true, estado: 'cerrado' }).eq('id', id)
  if (error) return { error: 'No se pudo archivar.' }
  revalidatePath('/')
  return { success: true }
}

export async function obtenerRespuestasFormulario(formularioId: string) {
  await exigirAdmin()
  noStore()
  const [config, data] = await Promise.all([
    supabase.from('formularios_config').select('*').eq('id', formularioId).maybeSingle(),
    leerPaginas((desde, hasta) => supabase.from('formularios_respuestas').select('*').eq('formulario_id', formularioId).order('creado_at', { ascending: false }).order('id').range(desde, hasta)),
  ])
  if (config.error || !config.data) throw new Error('No se pudo actualizar la configuración del evento.')
  return { data, formulario: config.data as Formulario }
}

export async function actualizarCupoFormulario(formularioId: string, cupoMaximo: number | null) {
  await exigirAdmin()
  noStore()
  if (cupoMaximo !== null && (!Number.isInteger(cupoMaximo) || cupoMaximo < 1 || cupoMaximo > 2147483647)) {
    return { error: 'Ingresá una cantidad entera mayor a cero.' }
  }
  const cambios = { cupo_maximo: cupoMaximo }
  const { data, error } = await supabase.from('formularios_config').update(cambios)
    .eq('id', formularioId).eq('archivado', false).select('*').maybeSingle()
  if (error) return { error: 'No se pudo guardar el límite. Intentá nuevamente.' }
  if (!data) return { error: 'El evento no existe o está archivado.' }
  revalidatePath('/')
  revalidatePath(`/form/${data.slug}`)
  return { success: true, formulario: data as Formulario }
}

export async function actualizarRespuestaFormulario(id: string, datos: Record<string, string>) {
  await exigirAdmin()
  noStore()
  const form = await formularioEditableDeRespuesta(id)
  const validacion = validarDatosFormulario(form, datos)
  if (validacion.error || !validacion.datos) return { error: validacion.error }
  const limpio = validacion.datos
  const { error } = await supabase.from('formularios_respuestas').update({ datos: limpio }).eq('id', id)
  if (error) return { error: 'No se pudo actualizar.' }
  return { success: true }
}

// Pasa un inscripto de lista de espera a confirmado (cuando se libera un lugar)
export async function confirmarDeEspera(id: string) {
  await exigirAdmin()
  noStore()
  const form = await formularioEditableDeRespuesta(id)
  const { error } = await supabase.rpc('amp_confirmar_espera', { respuesta_id: id })
  if (error) return { error: error.code === 'P0001' ? error.message : 'No se pudo confirmar.' }
  after(async () => {
    const { data: respuesta } = await supabase.from('formularios_respuestas').select('datos').eq('id', id).single()
    if (respuesta?.datos?.email) {
      const { enviarConfirmacionInscripcion } = await import('@/lib/email-confirmacion')
      await enviarConfirmacionInscripcion(form, respuesta.datos.email, false, id)
    }
  })
  return { success: true }
}

export async function marcarPresente(id: string, presente: boolean) {
  await exigirAdmin()
  noStore()
  await formularioEditableDeRespuesta(id)
  const { error } = await supabase.from('formularios_respuestas').update({ presente }).eq('id', id)
  if (error) return { error: 'No se pudo actualizar el check-in.' }
  return { success: true }
}

export async function borrarRespuestaFormulario(id: string) {
  await exigirAdmin()
  noStore()
  await formularioEditableDeRespuesta(id)
  const { error } = await supabase.from('formularios_respuestas').delete().eq('id', id)
  if (error) return { error: 'No se pudo borrar.' }
  return { success: true }
}

async function formularioEditableDeRespuesta(id: string): Promise<Formulario> {
  const { data: respuesta } = await supabase.from('formularios_respuestas').select('formulario_id').eq('id', id).single()
  if (!respuesta) throw new Error('Inscripción no encontrada.')
  const { data: form } = await supabase.from('formularios_config').select('*').eq('id', respuesta.formulario_id).single()
  if (!form || form.archivado) throw new Error('El evento está archivado. Reabrilo para modificar inscripciones.')
  return form as Formulario
}
export async function reabrirFormulario(id: string) {
  await exigirAdmin()
  const { error } = await supabase.from('formularios_config').update({ archivado: false, estado: 'cerrado' }).eq('id', id)
  if (error) return { error: 'No se pudo reabrir el evento.' }
  return { success: true }
}
