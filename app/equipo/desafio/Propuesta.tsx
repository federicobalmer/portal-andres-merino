'use client'
import { useEffect, useRef, useState, useTransition } from 'react'
import { comprobarParticipacion, enviarPropuesta } from '@/app/actions/desafio'
import { nombreCompletoValido } from '@/lib/desafio-tecnico'

const PASOS = [
  { titulo: 'Tus datos', desde: 0, hasta: 0 },
  { titulo: 'Diagnóstico y productos', desde: 0, hasta: 3 },
  { titulo: 'Preparación y aplicación', desde: 3, hasta: 5 },
  { titulo: 'Costo, tránsito y alternativa', desde: 5, hasta: 8 },
] as const

export function Propuesta({ preguntas, envio }: { preguntas: string[]; envio: string }) {
  const [paso, setPaso] = useState(0)
  const [numero, setNumero] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [pendiente, iniciar] = useTransition()
  const encabezado = useRef<HTMLHeadingElement>(null)
  const cambioDePaso = useRef(false)
  const consultaNombre = useRef<{ nombre: string; resultado: ReturnType<typeof comprobarParticipacion> } | null>(null)
  const ultimo = paso === PASOS.length - 1

  useEffect(() => {
    if (!cambioDePaso.current) return
    cambioDePaso.current = false
    encabezado.current?.focus({ preventScroll: true })
    encabezado.current?.scrollIntoView({ block: 'start' })
  }, [paso, numero])

  function irAPaso(destino: number) {
    cambioDePaso.current = true
    setError('')
    setPaso(destino)
  }

  function consultarNombre(nombre: string) {
    if (consultaNombre.current?.nombre === nombre) return consultaNombre.current.resultado
    const resultado = comprobarParticipacion(nombre)
    consultaNombre.current = { nombre, resultado }
    return resultado
  }

  function anticiparConsulta(valor: string) {
    const nombre = valor.trim()
    if (!nombreCompletoValido(nombre)) return
    const consulta = consultarNombre(nombre)
    void consulta.catch(() => {
      if (consultaNombre.current?.resultado === consulta) consultaNombre.current = null
    })
  }

  function continuar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const campos = form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input:required, textarea:required')
    for (const campo of campos) {
      if (!campo.value.trim()) {
        campo.value = ''
        campo.reportValidity()
        return
      }
    }
    if (paso === 0) {
      const nombre = form.elements.namedItem('nombre') as HTMLInputElement
      setError('')
      iniciar(async () => {
        try {
          const res = await consultarNombre(nombre.value.trim())
          if (res.error) { consultaNombre.current = null; setError(res.error) }
          else irAPaso(1)
        } catch {
          consultaNombre.current = null
          setError('No se pudo verificar tu participación. Volvé a intentarlo.')
        }
      })
      return
    }
    if (!ultimo) { irAPaso(paso + 1); return }
    const datos = new FormData(form)
    setError('')
    iniciar(async () => {
      try {
        const res = await enviarPropuesta(datos)
        if (res.numero !== undefined) {
          cambioDePaso.current = true
          setNumero(res.numero)
        } else setError(res.error)
      } catch { setError('No se pudo confirmar el envío. Tus respuestas siguen en el formulario.') }
    })
  }

  if (numero !== null) return <section className="reto-panel reto-recibida">
    <h2 ref={encabezado} tabIndex={-1}>Propuesta N.º {numero} recibida</h2>
    <p>El jurado ya puede evaluarla. Gracias por participar.</p>
  </section>

  return <form className="reto-panel reto-formulario reto-propuesta" onSubmit={continuar}>
    <input type="hidden" name="envio" value={envio} />
    <div className="reto-paso">
      <h2 ref={encabezado} tabIndex={-1} aria-describedby="avance-propuesta">{PASOS[paso].titulo}</h2>
      <span id="avance-propuesta">Paso {paso + 1} de {PASOS.length}</span>
    </div>
    {PASOS.map(({ titulo, desde, hasta }, i) => <fieldset key={titulo} hidden={paso !== i} aria-label={titulo}>
      {i === 0 ? <>
        <p className="reto-ayuda">Podés enviar una propuesta por nombre y apellido. El jurado la evalúa por número.</p>
        <div className="reto-identidad">
          <label>Nombre y apellido<input name="nombre" required={paso === i} readOnly={pendiente} maxLength={120} autoComplete="name" onBlur={e => anticiparConsulta(e.currentTarget.value)} /></label>
          <label>Sucursal<input name="sucursal" required={paso === i} readOnly={pendiente} maxLength={100} /></label>
        </div>
      </> : preguntas.slice(desde, hasta).map((pregunta, j) => <label key={pregunta}>
        {desde + j + 1}. {pregunta}
        <textarea name={'respuesta-' + (desde + j)} required={paso === i} maxLength={3000} rows={3} />
      </label>)}
    </fieldset>)}
    {error && <p role="alert" className="reto-error">{error}</p>}
    <div className="reto-acciones">
      {paso > 0 && <button className="reto-atras" type="button" disabled={pendiente} onClick={() => irAPaso(paso - 1)}>Atrás</button>}
      <button className="btn btn-primary" type="submit" disabled={pendiente}>{ultimo ? (pendiente ? 'Enviando…' : 'Enviar propuesta') : (pendiente ? 'Verificando…' : 'Continuar')}</button>
    </div>
  </form>
}
