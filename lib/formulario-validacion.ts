import { CAMPOS_FORM, cierreAutomaticoEvento, type Formulario } from './formularios-tipos'

export function errorHorarioFormulario(form: Pick<Formulario, 'fecha_apertura' | 'fecha_cierre' | 'fecha_evento' | 'hora_evento'>, ahora = new Date()) {
  if (form.fecha_apertura && ahora < new Date(form.fecha_apertura)) return 'Este registro estará disponible el día del evento.'
  if (form.fecha_cierre && ahora >= new Date(form.fecha_cierre)) return 'El plazo de inscripción ya finalizó.'
  const cierre = cierreAutomaticoEvento(form.fecha_evento, form.hora_evento)
  if (cierre && ahora >= cierre) return 'El evento ya finalizó. Las inscripciones están cerradas.'
  return null
}

export function estadoInscripcion(
  form: Pick<Formulario, 'estado' | 'archivado' | 'fecha_apertura' | 'fecha_cierre' | 'fecha_evento' | 'hora_evento' | 'cupo_maximo' | 'lista_espera'>,
  confirmados: number,
  ahora = new Date(),
) {
  if (form.archivado) return { tipo: 'archivado', etiqueta: 'Archivado', mensaje: 'Las inscripciones están cerradas.' } as const
  if (form.estado !== 'abierto') return { tipo: 'cerrado', etiqueta: 'Inscripciones cerradas', mensaje: 'Las inscripciones están cerradas.' } as const
  const mensaje = errorHorarioFormulario(form, ahora)
  if (mensaje) {
    if (form.fecha_apertura && ahora < new Date(form.fecha_apertura)) return { tipo: 'programado', etiqueta: 'Inscripciones próximamente', mensaje } as const
    return { tipo: 'cerrado', etiqueta: 'Inscripciones cerradas', mensaje } as const
  }
  if (form.cupo_maximo && confirmados >= form.cupo_maximo) {
    if (form.lista_espera) return { tipo: 'espera', etiqueta: 'Cupos completados · Lista de espera', mensaje: 'Cupos completados. Podés anotarte en lista de espera.' } as const
    return { tipo: 'completo', etiqueta: 'Cupos completados', mensaje: 'Ya se ocuparon todos los lugares de este evento.' } as const
  }
  return { tipo: 'abierto', etiqueta: 'Inscripción abierta', mensaje: '' } as const
}

export function validarDatosFormulario(form: Pick<Formulario, 'campos' | 'campos_custom' | 'email_opcional'>, datos: Record<string, string>) {
  const limpio: Record<string, string> = {}
  const custom = form.campos_custom ?? []
  for (const id of [...form.campos, ...custom.map(c => c.id)]) {
    if (typeof datos[id] !== 'string' && datos[id] != null) return { error: 'Revisá los datos ingresados.' }
    const valor = String(datos[id] ?? '').trim()
    if (!valor && !(id === 'email' && form.email_opcional)) return { error: 'Completá todos los campos obligatorios.' }
    if (valor.length > (id === 'email' ? 254 : id === 'telefono' ? 32 : 500)) return { error: `El campo ${id} es demasiado largo.` }
    const opciones = custom.find(c => c.id === id)
    if (opciones?.tipo === 'opciones' && !opciones.opciones?.includes(valor)) return { error: `Elegí una opción válida en ${opciones.label}.` }
    limpio[id] = valor
  }
  if (limpio.email) {
    limpio.email = limpio.email.toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(limpio.email)) return { error: 'Ingresá un email válido.' }
  }
  if (limpio.telefono) {
    const tel = limpio.telefono.replace(/[\s().-]/g, '')
    if (!/^\+?\d{7,15}$/.test(tel)) return { error: 'Ingresá un teléfono válido, con código de área.' }
    limpio.telefono = tel
  }
  if (limpio.dni && !/^\d{6,12}$/.test(limpio.dni)) return { error: 'Ingresá un DNI válido.' }
  return { datos: limpio }
}
export function validarCamposFormulario(form: Partial<Formulario>) {
  const ids = [...(form.campos ?? []), ...(form.campos_custom ?? []).map(c => c.id)]
  if (new Set(ids).size !== ids.length || ids.some(id => !id || !/^[a-z0-9_-]+$/.test(id))) return 'Los campos deben tener identificadores únicos y no vacíos.'
  if ((form.campos ?? []).some(id => !CAMPOS_FORM.some(c => c.id === id))) return 'Hay un campo no reconocido.'
  if ((form.campos_custom ?? []).some(c => !c.label?.trim() || !['text', 'opciones'].includes(c.tipo) || (c.tipo === 'opciones' && !c.opciones?.length))) return 'Revisá los nombres y opciones de los campos personalizados.'
  return null
}
