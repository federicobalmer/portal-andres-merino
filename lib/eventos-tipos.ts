// Tipos y catálogo de campos — SIN 'use server' (puede exportar constantes)

export const CAMPOS_DISPONIBLES = [
  { id: 'nombre', label: 'Nombre y apellido', tipo: 'text' },
  { id: 'dni', label: 'DNI', tipo: 'numeric' },
  { id: 'email', label: 'Email', tipo: 'email' },
  { id: 'telefono', label: 'Teléfono', tipo: 'numeric' },
  { id: 'instagram', label: 'Instagram', tipo: 'text' },
  { id: 'sucursal', label: 'Sucursal', tipo: 'text' },
  { id: 'monto', label: 'Monto', tipo: 'numeric' },
] as const

export type TriviaPregunta = { pregunta: string; opciones: string[]; correcta: number }

export type Evento = {
  id: string
  nombre: string
  codigo_acceso: string
  titulo: string | null
  subtitulo: string | null
  campos_activos: string[]
  trivia: TriviaPregunta[] | null
  premios_texto: string | null
  estado: string
  creado_at?: string
}
