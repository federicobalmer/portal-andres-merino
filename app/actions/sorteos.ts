'use server'
import { unstable_noStore as noStore } from 'next/cache'
import { supabase } from '@/lib/supabase'
import { exigirAdmin, crearSesionAdmin, haySesionAdmin, eliminarSesionAdmin } from '@/lib/admin-session'
import { leerPaginas } from '@/lib/paginacion'
import { randomInt, timingSafeEqual } from 'node:crypto'

async function exigirArchivoEditable() {
  await exigirAdmin()
  const { data } = await supabase.from('app_config').select('valor').eq('id', 'archivo_mundial_abierto').maybeSingle()
  if (data?.valor !== true) throw new Error('El sorteo está archivado. Habilitá la edición del archivo para modificarlo.')
}
async function guardarActa(criterio: string, resultados: unknown) {
  const { error } = await supabase.from('amp_actas').insert({ campana: 'Mundial 2026', criterio, resultados })
  if (error) throw new Error('No se pudo guardar el acta. El resultado no será revelado.')
}

const tablaMap: Record<string, string> = {
  ventas: 'sorteo_ventas',
  interno: 'sorteo_interno',
  charla: 'sorteo_charla',
  redes: 'sorteo_redes',
}

// Normaliza nombres al guardar: espacios colapsados + Mayúscula Inicial
function normalizarNombre(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/(^|[\s'-])\p{L}/gu, c => c.toUpperCase())
}

export async function registrarVenta(formData: FormData) {
  void formData
  return { error: 'La campaña Mundial 2026 finalizó. No se reciben nuevas facturas.' }
}

export async function registrarInterno(formData: FormData) {
  void formData
  return { error: 'La campaña Mundial 2026 finalizó. No se reciben nuevos pronósticos.' }
}

export async function guardarResultadosOficiales(
  res: { id: string; res_arg: number; res_riv: number }[]
) {
  await exigirArchivoEditable()
  noStore()
  if (!Array.isArray(res) || res.length !== 3 || new Set(res.map(r => r.id)).size !== 3 || res.some(r => !['16-jun', '22-jun', '27-jun'].includes(r.id) || ![r.res_arg, r.res_riv].every(n => Number.isInteger(n) && n >= 0 && n <= 99))) return { error: 'Completá los tres marcadores con números entre 0 y 99.' }
  const { error } = await supabase.rpc('amp_resultados_oficiales', { resultados: res })
  if (error) return { error: 'No se pudieron guardar los resultados. No se aplicó ningún cambio.' }
  return { success: true }
}

export async function obtenerResultadosOficiales() {
  await exigirAdmin()
  noStore()
  const { data } = await supabase
    .from('partidos')
    .select('id, descripcion, res_arg, res_riv')
    .order('inicio')
  return data ?? []
}

// Motor ponderado: una chance por acierto, un único ganador.
export async function sortearInternoPonderado() {
  try {
    await exigirArchivoEditable()
    noStore()
    const { data: partidos } = await supabase
      .from('partidos').select('id, res_arg, res_riv').order('inicio')
    const oficiales = partidos ?? []
    if (oficiales.length < 3 || oficiales.some(p => p.res_arg === null || p.res_riv === null)) {
      return { error: 'Cargá primero los resultados oficiales de los 3 partidos.' }
    }
    const [o1, o2, o3] = oficiales

    const participantes = await leerPaginas((d, h) => supabase.from('sorteo_interno').select('*').order('id').range(d, h))
    if (!participantes?.length) return { error: 'No hay participantes cargados.' }

    // Calcular aciertos (marcador exacto) → chances (0 a 3) + detalle de qué acertó
    const conChances = participantes.map(p => {
      const detalle: string[] = []
      if (p.p1_arg === o1.res_arg && p.p1_riv === o1.res_riv) detalle.push(`Argelia ${o1.res_arg}-${o1.res_riv}`)
      if (p.p2_arg === o2.res_arg && p.p2_riv === o2.res_riv) detalle.push(`Austria ${o2.res_arg}-${o2.res_riv}`)
      if (p.p3_arg === o3.res_arg && p.p3_riv === o3.res_riv) detalle.push(`Jordania ${o3.res_arg}-${o3.res_riv}`)
      return { ...p, aciertos: detalle.length, aciertosDetalle: detalle.join(' · ') }
    })

    // Array ponderado: el id se repite según sus chances
    let bolillero: string[] = []
    for (const p of conChances) {
      for (let i = 0; i < p.aciertos; i++) bolillero.push(p.id)
    }
    if (bolillero.length === 0) {
      return { error: 'Ningún participante acertó marcadores. No hay chances en el sorteo.' }
    }

    const byId = new Map(conChances.map(p => [p.id, p]))
    const sacarUno = () => {
      const idx = randomInt(bolillero.length)
      const ganadorId = bolillero[idx]
      // Eliminar TODAS las chances del ganador para que no gane dos premios
      bolillero = bolillero.filter(id => id !== ganadorId)
      return byId.get(ganadorId) ?? null
    }

    const ganador = sacarUno()
    await guardarActa('Interno: aciertos exactos ponderados', { ganador, total: participantes.length })
    return { ganador, total: participantes.length }
  } catch {
    return { error: 'Error inesperado al sortear.' }
  }
}

// Sorteo de ventas: un único ganador de la camiseta.
// Cada factura es una chance (más vendés, más chances).
export async function sortearVentasPodio(partido?: string) {
  try {
    await exigirArchivoEditable()
    noStore()
    const data = await leerPaginas((d, h) => {
      let q = supabase.from('sorteo_ventas').select('*').gte('monto', 150000).order('id')
      if (partido) q = q.eq('partido', partido)
      return q.range(d, h)
    })
    if (!data?.length) return { error: 'No hay participantes para este sorteo.' }

    const bolillero = [...data]
    const ganador = bolillero[randomInt(bolillero.length)]
    await guardarActa('Ventas: una chance por factura', { ganador, total: data.length })

    return { ganador, total: data.length }
  } catch {
    return { error: 'Error inesperado al sortear.' }
  }
}

// Redes: cargar participantes que acertaron el resultado de un partido (pegados de los comentarios).
// Acepta un texto con un usuario por línea; ignora vacíos y duplicados.
export async function agregarRedes(texto: string, partido: string) {
  await exigirArchivoEditable()
  noStore()
  if (!partido) return { error: 'Elegí un partido.' }
  // Son usuarios de Instagram: limpiar @ inicial, espacios y pasar a minúscula. No capitalizar.
  const nombres = texto
    .split('\n')
    .map(n => n.trim().replace(/^@+/, '').replace(/\s+/g, '').toLowerCase())
    .filter(Boolean)
  if (!nombres.length) return { error: 'Pegá al menos un usuario.' }

  const filas = [...new Set(nombres)].map(nombre => ({ nombre, partido }))
  const { error } = await supabase
    .from('sorteo_redes')
    .upsert(filas, { onConflict: 'nombre,partido', ignoreDuplicates: true })
  if (error) return { error: 'No se pudieron guardar los participantes.' }
  return { success: true, agregados: filas.length }
}

// Participantes de redes de un partido específico.
export async function obtenerRedes(partido: string) {
  await exigirAdmin()
  noStore()
  const data = await leerPaginas((d, h) => supabase.from('sorteo_redes').select('*').eq('partido', partido).order('creado_at', { ascending: false }).order('id').range(d, h))
  return { data }
}

// Sorteo de redes: un único ganador al azar entre los que acertaron ese partido (Fisher-Yates con crypto).
export async function sortearRedes(partido: string) {
  try {
    await exigirArchivoEditable()
    noStore()
    const data = await leerPaginas((d, h) => supabase.from('sorteo_redes').select('*').eq('partido', partido).order('id').range(d, h))
    if (!data?.length) return { error: 'No hay participantes cargados para este partido.' }

    const pool = [...data]
    for (let i = pool.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [pool[i], pool[j]] = [pool[j], pool[i]]
    }

    const resultado = { ganador: pool[0], total: pool.length }
    await guardarActa(`Redes: ${partido}`, resultado)
    return resultado
  } catch {
    return { error: 'Error inesperado al sortear.' }
  }
}

export async function registrarCharla(formData: FormData) {
  void formData
  return { error: 'La charla UM finalizó. Conservamos los resultados en el archivo.' }
}

export async function sortearCharlaRanking(cantidad: number) {
  await exigirArchivoEditable()
  noStore()
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 100) {
    return { error: 'Ingresá una cantidad de premios válida.' }
  }
  const data = await leerPaginas((d, h) => supabase.from('sorteo_charla').select('*').gt('aciertos', 0).order('aciertos', { ascending: false }).order('creado_at', { ascending: true }).order('id').range(d, h))
  if (!data?.length) return { error: 'No hay participantes con respuestas correctas.' }

  const resultado = {
    ganadores: data.slice(0, cantidad),
    totalParticipantes: data.length,
    totalAprobados: data.filter(p => p.respuestas_correctas).length,
  }
  await guardarActa('Charla histórica: aciertos y orden de envío (no duración)', resultado)
  return resultado
}

export async function verificarAdmin(usuario: string, password: string) {
  noStore()
  const okUser = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  const okPass = process.env.ADMIN_PASSWORD?.trim()
  if (!okUser || !okPass) return { ok: false }
  const recibido = Buffer.from(String(password).trim()), esperado = Buffer.from(okPass)
  if (String(usuario).trim().toLowerCase() === okUser && recibido.length === esperado.length && timingSafeEqual(recibido, esperado)) {
    await crearSesionAdmin()
    return { ok: true }
  }
  return { ok: false }
}


export async function obtenerEstadisticasVentas() {
  await exigirAdmin()
  noStore()
  const { data, error } = await supabase.rpc('amp_estadisticas_ventas')
  if (error || !data) throw new Error('No se pudieron consultar las estadísticas.')
  return data as { total: number; ranking: { nombre: string; sucursal: string; ventas: number; monto: number }[]; registros: { nombre: string; sucursal: string; creado_at: string; cantidad: number }[] }
}

export async function obtenerParticipantes(modulo: string) {
  await exigirAdmin()
  noStore()
  if (!tablaMap[modulo]) return { error: 'Módulo no válido.' }
  const data = await leerPaginas((d, h) => supabase.from(tablaMap[modulo]).select('*').order('creado_at', { ascending: false }).order('id').range(d, h))
  return { data }
}

export async function actualizarVenta(id: string, campos: { nombre?: string; nro_comprobante?: string; monto?: number }) {
  await exigirArchivoEditable()
  noStore()
  if (campos.monto !== undefined && (!Number.isFinite(campos.monto) || campos.monto < 150000)) return { error: 'El monto mínimo es $150.000.' }
  if (campos.nro_comprobante !== undefined && !/^\d{4}$/.test(campos.nro_comprobante)) return { error: 'El comprobante debe tener 4 dígitos.' }
  if (campos.nombre !== undefined) { campos.nombre = normalizarNombre(campos.nombre); if (!campos.nombre) return { error: 'Ingresá el nombre.' } }
  const payload = { ...(campos.nombre !== undefined && { nombre: campos.nombre }), ...(campos.monto !== undefined && { monto: campos.monto }), ...(campos.nro_comprobante !== undefined && { nro_comprobante: campos.nro_comprobante }) }
  const { error } = await supabase.from('sorteo_ventas').update(payload).eq('id', id)
  if (error) return { error: 'No se pudo actualizar.' }
  return { success: true }
}

export async function borrarParticipante(modulo: string, id: string) {
  await exigirArchivoEditable()
  noStore()
  if (!tablaMap[modulo]) return { error: 'Módulo no válido.' }
  const { error } = await supabase
    .from(tablaMap[modulo])
    .delete()
    .eq('id', id)

  if (error) return { error: 'No se pudo borrar.' }
  return { success: true }
}

export async function estadoSesionAdmin() { return { ok: await haySesionAdmin() } }
export async function cerrarSesionAdmin() { await eliminarSesionAdmin(); return { ok: true } }
export async function estadoArchivoMundial() {
  await exigirAdmin()
  const { data } = await supabase.from('app_config').select('valor').eq('id', 'archivo_mundial_abierto').maybeSingle()
  return data?.valor === true
}
export async function reabrirArchivoMundial(abierto: boolean) {
  await exigirAdmin()
  if (typeof abierto !== 'boolean') return { error: 'Modo de archivo no válido.' }
  const { error } = await supabase.from('app_config').upsert({ id: 'archivo_mundial_abierto', valor: abierto })
  if (error) return { error: 'No se pudo cambiar el modo del archivo.' }
  return { success: true }
}
export async function obtenerActas() {
  await exigirAdmin()
  return { data: await leerPaginas((d, h) => supabase.from('amp_actas').select('*').order('creado_at', { ascending: false }).order('id').range(d, h)) }
}
