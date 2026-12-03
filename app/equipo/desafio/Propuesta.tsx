'use client'
import { useState, useTransition } from 'react'
import { enviarPropuesta } from '@/app/actions/desafio'

export function Propuesta({ preguntas, envio }: { preguntas: string[]; envio: string }) {
  const [numero, setNumero] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [pendiente, iniciar] = useTransition()

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const datos = new FormData(e.currentTarget)
    setError('')
    iniciar(async () => {
      try {
        const res = await enviarPropuesta(datos)
        if (res.numero !== undefined) setNumero(res.numero)
        else setError(res.error)
      } catch { setError('No se pudo confirmar el envío. Tus respuestas siguen en el formulario.') }
    })
  }

  if (numero !== null) return <section className="reto-panel" role="status">
    <h2>Propuesta N.º {numero} recibida</h2><p>El jurado ya puede evaluarla. Gracias por participar.</p>
  </section>

  return <form className="reto-panel reto-formulario" onSubmit={enviar}>
    <input type="hidden" name="envio" value={envio} />
    <fieldset><legend>Tus datos</legend>
      <div className="reto-identidad">
        <label>Nombre y apellido<input name="nombre" required maxLength={120} autoComplete="name" /></label>
        <label>Sucursal<input name="sucursal" required maxLength={100} /></label>
      </div>
    </fieldset>
    <fieldset><legend>Tu propuesta</legend>
      <p className="reto-ayuda">El jurado recibe las respuestas sin tu nombre ni sucursal. Dejá esos datos sólo en los campos de arriba.</p>
      {preguntas.map((pregunta, i) => <label key={pregunta}>
        {i + 1}. {pregunta}
        <textarea name={'respuesta-' + i} required maxLength={3000} rows={3} />
      </label>)}
    </fieldset>
    {error && <p role="alert" className="reto-error">{error}</p>}
    <button className="btn btn-primary" disabled={pendiente}>{pendiente ? 'Enviando…' : 'Enviar propuesta'}</button>
  </form>
}
