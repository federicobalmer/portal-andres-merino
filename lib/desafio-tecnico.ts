export const RUTA_DESAFIO = '/equipo/desafio'
export const ID_DESAFIO = 'tecnico-01'
export const NUM_PREGUNTAS = 8
export type RolDesafio = 'vendedores' | 'jurado'
export type FichaDesafio = {
  titulo: string
  subtitulo: string
  sede: string
  jurado: string
  situacion: string
  consigna: string
  preguntas: string[]
  fotos: { archivo: string; texto: string; miniatura?: string; etiqueta?: string }[]
}

export const CRITERIOS = [
  { nombre: 'Conocimiento técnico', detalle: 'Selección y justificación de los productos.', maximo: 30 },
  { nombre: 'Procedimiento', detalle: 'Diagnóstico, preparación y aplicación.', maximo: 25 },
  { nombre: 'Resistencia y durabilidad', detalle: 'Adecuación al tránsito y a las condiciones del soporte.', maximo: 20 },
  { nombre: 'Seguridad', detalle: 'Precauciones y condiciones para habilitar el tránsito.', maximo: 15 },
  { nombre: 'Costo-beneficio', detalle: 'Cantidades, supuestos y costo estimado.', maximo: 10 },
] as const

export function esUUID(valor: unknown): valor is string {
  return typeof valor === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(valor)
}

function texto(datos: FormData, clave: string) {
  const valor = datos.get(clave)
  return typeof valor === 'string' ? valor.trim() : ''
}

export function nombreCompletoValido(nombre: unknown): nombre is string {
  return typeof nombre === 'string' && nombre.length <= 120 && /\S\s+\S/u.test(nombre.trim())
}

export function plazoTerminado(cierre: string | null, ahora = Date.now()) {
  return cierre !== null && ahora >= Date.parse(cierre)
}

export function ultimoMinutoParaParticipar(cierre: string) {
  const ultimo = new Date(Date.parse(cierre) - 1)
  const zona = 'America/Argentina/Mendoza'
  const fecha = ultimo.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', timeZone: zona })
  const hora = ultimo.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: zona })
  return fecha + ' a las ' + hora
}

export function leerPropuesta(datos: FormData) {
  const nombre = texto(datos, 'nombre')
  const sucursal = texto(datos, 'sucursal')
  const envio = texto(datos, 'envio')
  const respuestas = Array.from({ length: NUM_PREGUNTAS }, (_, i) => texto(datos, 'respuesta-' + i))
  if (!esUUID(envio)) return { error: 'Actualizá la página para iniciar tu propuesta.' } as const
  if (!nombreCompletoValido(nombre)) return { error: 'Escribí tu nombre y apellido.' } as const
  if (!sucursal || sucursal.length > 100) return { error: 'Revisá tu sucursal.' } as const
  if (respuestas.some(r => !r || r.length > 3000)) return { error: 'Completá las ocho respuestas, con hasta 3000 caracteres cada una.' } as const
  return { valor: { nombre, sucursal, envio, respuestas } } as const
}

export function leerEvaluacion(datos: FormData) {
  const puntos = CRITERIOS.map((_, i) => {
    const valor = texto(datos, 'puntos-' + i)
    return /^\d{1,2}$/.test(valor) ? Number(valor) : NaN
  })
  if (puntos.some((n, i) => !Number.isInteger(n) || n > CRITERIOS[i].maximo)) {
    return { error: 'Ingresá un puntaje entero dentro del máximo de cada criterio.' } as const
  }
  const observacion = texto(datos, 'observacion')
  if (observacion.length > 2000) return { error: 'La devolución admite hasta 2000 caracteres.' } as const
  return { valor: { puntos, observacion } } as const
}

// Ordena las propuestas evaluadas de mayor a menor puntaje. Los empates comparten puesto (1, 2, 2, 4).
export function rankingPropuestas<T extends { id: number; total: number | null }>(propuestas: T[]) {
  const evaluadas = propuestas.filter((p): p is T & { total: number } => p.total !== null)
    .sort((a, b) => b.total - a.total || a.id - b.id)
  let puesto = 0
  const ranking = evaluadas.map((p, i) => {
    if (i === 0 || p.total !== evaluadas[i - 1].total) puesto = i + 1
    return { ...p, puesto }
  })
  const pendientes = propuestas.filter(p => p.total === null).sort((a, b) => a.id - b.id)
  return { ranking, pendientes }
}
