'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { CRITERIOS, RUTA_DESAFIO } from '@/lib/desafio-tecnico'
import { guardarEvaluacion } from '@/app/actions/desafio'

export function Evaluacion({ id, revision, puntos, observacion }: { id: number; revision: number; puntos: number[] | null; observacion: string }) {
  const router = useRouter()
  const [valores, setValores] = useState(CRITERIOS.map((_, i) => puntos?.[i]?.toString() ?? ''))
  const [error, setError] = useState('')
  const [pendiente, iniciar] = useTransition()
  const completo = valores.every((v, i) => /^\d{1,2}$/.test(v) && Number(v) <= CRITERIOS[i].maximo)
  const total = completo ? valores.reduce((suma, v) => suma + Number(v), 0) : '—'

  function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const datos = new FormData(e.currentTarget)
    setError('')
    iniciar(async () => {
      try {
        const res = await guardarEvaluacion(id, revision, datos)
        if (res.error) setError(res.error)
        else { router.push(RUTA_DESAFIO + '/jurado'); router.refresh() }
      } catch { setError('No se pudo confirmar el guardado. Revisá la propuesta antes de reintentar.') }
    })
  }

  return <form className="reto-panel reto-formulario" onSubmit={guardar}>
    <h2>Evaluación manual</h2>
    {CRITERIOS.map((c, i) => <div className="reto-puntaje" key={c.nombre}>
      <label htmlFor={'puntos-' + i}>{c.nombre}<small>{c.detalle}</small></label>
      <div><input id={'puntos-' + i} name={'puntos-' + i} type="number" required min={0} max={c.maximo} step={1}
        value={valores[i]} onChange={e => setValores(prev => prev.map((v, j) => i === j ? e.target.value : v))} />
        <span> / {c.maximo}</span></div>
    </div>)}
    <label>Devolución técnica (opcional)<textarea name="observacion" defaultValue={observacion} rows={3} maxLength={2000} /></label>
    <p className="reto-total" aria-live="polite">Total <strong>{total} / 100</strong></p>
    {error && <p role="alert" className="reto-error">{error}</p>}
    <button className="btn btn-primary" disabled={pendiente}>{pendiente ? 'Guardando…' : 'Guardar evaluación'}</button>
  </form>
}
