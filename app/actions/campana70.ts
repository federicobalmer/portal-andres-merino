'use server'
import { unstable_noStore as noStore } from 'next/cache'
import { supabase } from '@/lib/supabase'
import { exigirAdmin } from '@/lib/admin-session'
import { leerPaginas } from '@/lib/paginacion'
import { randomInt } from 'node:crypto'

async function exigirMecanicaAbierta(mecanica: string) {
  await exigirAdmin()
  const { count, error } = await supabase.from('campana70_ganadores').select('id', { count: 'exact', head: true }).eq('mecanica', mecanica)
  if (error) throw new Error('No se pudo verificar el cierre de la campaña.')
  if (count) throw new Error('Esta mecánica ya está cerrada. Sus resultados se conservan sin modificaciones.')
}

// Corte de antigüedad: fecha de inicio de la promoción (7/8/2026)
const CORTE = { anio: 2026, mes: 8, dia: 7 }

// Parsea YYYY-MM-DD como componentes puros, sin pasar por Date (evita corrimientos por huso horario)
function calcularCupones(fechaIngreso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(fechaIngreso)
  if (!m) return 1
  const anioI = Number(m[1]), mesI = Number(m[2]), diaI = Number(m[3])
  let anios = CORTE.anio - anioI
  const mesDia = CORTE.mes - mesI || CORTE.dia - diaI
  if (mesDia < 0) anios--
  return Math.min(20, Math.max(1, anios))
}

// ── Ranking de Ventas (% crecimiento litros 2026 vs 2025) ──

export async function listarVendedores70() {
  await exigirAdmin()
  noStore()
  const data = await leerPaginas((d, h) => supabase.from('campana70_vendedores').select('*').order('nombre').order('id').range(d, h))
  return { data }
}

export async function guardarVendedor70(v: {
  id?: string; nombre: string; sucursal?: string; litros_2025: number; litros_2026: number
}) {
  await exigirMecanicaAbierta('ventas')
  noStore()
  if (!v.nombre?.trim()) return { error: 'El nombre es obligatorio.' }
  if (![v.litros_2025, v.litros_2026].every(n => Number.isFinite(n) && n >= 0)) return { error: 'Los litros deben ser números no negativos.' }
  const payload = {
    nombre: v.nombre.trim(),
    sucursal: v.sucursal?.trim() || null,
    litros_2025: v.litros_2025 || 0,
    litros_2026: v.litros_2026 || 0,
    actualizado_at: new Date().toISOString(),
  }
  if (v.id) {
    const { error } = await supabase.from('campana70_vendedores').update(payload).eq('id', v.id)
    if (error) return { error: 'No se pudo actualizar.' }
  } else {
    const { error } = await supabase.from('campana70_vendedores').insert(payload)
    if (error) return { error: 'No se pudo crear.' }
  }
  return { success: true }
}

export async function borrarVendedor70(id: string) {
  await exigirMecanicaAbierta('ventas')
  noStore()
  const { error } = await supabase.from('campana70_vendedores').delete().eq('id', id)
  if (error) return { error: 'No se pudo borrar.' }
  return { success: true }
}

export async function rankingVentas70() {
  await exigirAdmin()
  noStore()
  const data = await leerPaginas((d, h) => supabase.from('campana70_vendedores').select('*').order('id').range(d, h))

  const conCrecimiento = data.map(v => {
    const l25 = Number(v.litros_2025)
    const l26 = Number(v.litros_2026)
    const crecimiento = l25 > 0 ? ((l26 - l25) / l25) * 100 : (l26 > 0 ? Infinity : 0)
    return { ...v, crecimiento }
  })

  conCrecimiento.sort((a, b) => {
    if (b.crecimiento !== a.crecimiento) return b.crecimiento - a.crecimiento
    return Number(b.litros_2026) - Number(a.litros_2026) // desempate: más litros 2026
  })

  return { data: conCrecimiento }
}

export async function cerrarRankingVentas70() {
  await exigirMecanicaAbierta('ventas')
  noStore()
  const { data } = await rankingVentas70()
  const top3 = data.slice(0, 3)
  if (top3.length < 1) return { error: 'No hay vendedores cargados.' }

  const filas = top3.map((v, i) => ({
    mecanica: 'ventas' as const,
    puesto: i + 1,
    nombre: v.nombre,
    detalle: { sucursal: v.sucursal, crecimiento: Number.isFinite(v.crecimiento) ? v.crecimiento : 'Infinity', litros_2025: v.litros_2025, litros_2026: v.litros_2026 },
  }))
  const { error } = await supabase.rpc('amp_cerrar_campana70', { mecanica_elegida: 'ventas', ganadores: filas })
  if (error) return { error: 'No se pudo guardar el cierre.' }
  return { success: true, ganadores: filas }
}

// ── Sorteo por Antigüedad (ponderado por cupones, sin repetir ganador) ──

export async function listarAntiguedad70() {
  await exigirAdmin()
  noStore()
  const data = await leerPaginas((d, h) => supabase.from('campana70_antiguedad').select('*').order('nombre').order('id').range(d, h))
  const conCupones = (data ?? []).map(p => ({ ...p, cupones: calcularCupones(p.fecha_ingreso) }))
  return { data: conCupones }
}

export async function guardarAntiguedad70(p: { id?: string; nombre: string; area?: string; fecha_ingreso: string }) {
  await exigirMecanicaAbierta('antiguedad')
  noStore()
  if (!p.nombre?.trim()) return { error: 'El nombre es obligatorio.' }
  if (!p.fecha_ingreso) return { error: 'La fecha de ingreso es obligatoria.' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.fecha_ingreso) || !Number.isFinite(new Date(p.fecha_ingreso).getTime()) || p.fecha_ingreso > new Date().toISOString().slice(0, 10)) return { error: 'La fecha de ingreso no es válida.' }
  const payload = { nombre: p.nombre.trim(), area: p.area?.trim() || null, fecha_ingreso: p.fecha_ingreso }
  if (p.id) {
    const { error } = await supabase.from('campana70_antiguedad').update(payload).eq('id', p.id)
    if (error) return { error: 'No se pudo actualizar.' }
  } else {
    const { error } = await supabase.from('campana70_antiguedad').insert(payload)
    if (error) return { error: 'No se pudo crear.' }
  }
  return { success: true }
}

export async function borrarAntiguedad70(id: string) {
  await exigirMecanicaAbierta('antiguedad')
  noStore()
  const { error } = await supabase.from('campana70_antiguedad').delete().eq('id', id)
  if (error) return { error: 'No se pudo borrar.' }
  return { success: true }
}

// Sorteo ponderado: 1 chance por cupón, 3 ganadores sin repetir (1º, 2º, 3º premio)
export async function sortearAntiguedad70() {
  try {
    await exigirMecanicaAbierta('antiguedad')
    noStore()
    const data = await leerPaginas((d, h) => supabase.from('campana70_antiguedad').select('*').order('id').range(d, h))
    if (!data?.length) return { error: 'No hay participantes cargados.' }

    const conCupones = data.map(p => ({ ...p, cupones: calcularCupones(p.fecha_ingreso) }))
    const byId = new Map(conCupones.map(p => [p.id, p]))

    let bolillero: string[] = []
    for (const p of conCupones) for (let i = 0; i < p.cupones; i++) bolillero.push(p.id)

    const sacarUno = () => {
      const idx = randomInt(bolillero.length)
      const ganadorId = bolillero[idx]
      bolillero = bolillero.filter(id => id !== ganadorId) // saca todas sus chances: no puede ganar 2 premios
      return byId.get(ganadorId) ?? null
    }

    const cantidad = Math.min(3, conCupones.length)
    const ganadores = []
    for (let i = 0; i < cantidad; i++) {
      const g = sacarUno()
      if (g) ganadores.push(g)
    }

    const filas = ganadores.map((g, i) => ({
      mecanica: 'antiguedad' as const,
      puesto: i + 1,
      nombre: g.nombre,
      detalle: { area: g.area, cupones: g.cupones, fecha_ingreso: g.fecha_ingreso },
    }))
    const { error: errorCierre } = await supabase.rpc('amp_cerrar_campana70', { mecanica_elegida: 'antiguedad', ganadores: filas })
    if (errorCierre) return { error: 'No se pudo guardar el cierre; no se revelaron ganadores.' }

    return { ganadores, totalParticipantes: data.length }
  } catch {
    return { error: 'Error inesperado al sortear.' }
  }
}

export async function obtenerGanadores70() {
  await exigirAdmin()
  noStore()
  const { data, error } = await supabase.from('campana70_ganadores').select('*').order('mecanica').order('puesto')
  if (error) throw new Error('No se pudieron consultar los ganadores guardados.')
  return { data }
}
