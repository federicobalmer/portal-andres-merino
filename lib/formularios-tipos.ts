// Tipos y catálogo de campos para el módulo Formularios — SIN 'use server'

export const CAMPOS_FORM = [
  { id: 'nombre', label: 'Nombre', tipo: 'text' },
  { id: 'apellido', label: 'Apellido', tipo: 'text' },
  { id: 'email', label: 'Email', tipo: 'email' },
  { id: 'telefono', label: 'Teléfono', tipo: 'numeric' },
  { id: 'empresa', label: 'Empresa', tipo: 'text' },
  { id: 'dni', label: 'DNI', tipo: 'numeric' },
  { id: 'ciudad', label: 'Ciudad', tipo: 'text' },
  { id: 'instagram', label: 'Instagram', tipo: 'text' },
] as const

export type CampoCustom = { id: string; label: string; tipo: string; opciones?: string[] }

export type Formulario = {
  id: string
  titulo: string
  descripcion: string | null
  slug: string
  campos: string[]
  email_opcional?: boolean
  campos_custom?: CampoCustom[]
  estado: string
  archivado?: boolean
  codigo_acceso?: string | null
  mostrar_en_cartelera?: boolean
  lista_espera?: boolean
  cupo_maximo?: number | null
  confirmados?: number
  fecha_apertura?: string | null
  fecha_cierre?: string | null
  fecha_evento?: string | null
  hora_evento?: string | null
  lugar_evento?: string | null
  creado_at?: string
}

// "2026-06-16" → "16 de junio de 2026". Si viene en otro formato (texto viejo), lo deja igual.
export function formatearFechaEvento(s: string | null | undefined): string {
  if (!s) return ''
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return s
  const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
  return `${Number(m[3])} de ${meses[Number(m[2]) - 1]} de ${m[1]}`
}

function momentoEvento(fecha: string | null | undefined, horario: string | null | undefined, tramo: 'inicio' | 'fin'): number | null {
  if (!fecha || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return null
  const horas = [...(horario ?? '').matchAll(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g)]
  const indicada = tramo === 'inicio' ? horas[0] : horas.at(-1)
  const hora = indicada ? `${indicada[1].padStart(2, '0')}:${indicada[2]}` : '23:59'
  const momento = new Date(`${fecha}T${hora}:00-03:00`).getTime()
  if (!Number.isFinite(momento) || new Date(momento - 3 * 3600000).toISOString().slice(0, 10) !== fecha) return null
  return momento
}

// Cierre automático 24 horas después del último horario indicado, en Mendoza.
export function cierreAutomaticoEvento(fecha: string | null | undefined, horario: string | null | undefined): Date | null {
  const fin = momentoEvento(fecha, horario, 'fin')
  return fin === null ? null : new Date(fin + 24 * 3600000)
}

export function esCapacitacionAnterior(form: Pick<Formulario, 'archivado' | 'fecha_evento' | 'hora_evento' | 'fecha_cierre'>, ahora = new Date()): boolean {
  if (form.archivado) return true
  const fin = cierreAutomaticoEvento(form.fecha_evento, form.hora_evento)
    ?? (form.fecha_cierre ? new Date(form.fecha_cierre) : null)
  return fin !== null && fin <= ahora
}

// La portada anuncia próximas fechas, aunque el formulario siga accesible por enlace.
export function eventoVigenteEnCartelera(fecha: string | null | undefined, horario: string | null | undefined, ahora = new Date()): boolean {
  const inicio = momentoEvento(fecha, horario, 'inicio')
  return inicio === null || ahora.getTime() < inicio
}

// Cierre expresado siempre en Mendoza (UTC-3), no en la zona de la notebook.
export function fechaCierreLocal(iso: string | null | undefined) {
  if (!iso) return ''
  const fecha = new Date(iso)
  if (!Number.isFinite(fecha.getTime())) return ''
  return new Date(fecha.getTime() - 3 * 3600000).toISOString().slice(0, 16)
}
export function fechaCierreUTC(local: string | null | undefined) {
  if (!local) return null
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return new Date(`${local}:00-03:00`).toISOString()
  const fecha = new Date(local)
  if (!Number.isFinite(fecha.getTime())) throw new Error('La fecha de cierre no es válida.')
  return fecha.toISOString()
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
}
