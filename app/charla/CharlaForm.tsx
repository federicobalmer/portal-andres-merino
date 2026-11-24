'use client'
import { useState, useTransition, useCallback } from 'react'
import { registrarCharla } from '@/app/actions/sorteos'
import { Toast } from '@/components/Toast'
import Link from 'next/link'
import type { Premio } from '@/app/actions/config'

const PREGUNTAS = [
  {
    id: 'q1',
    texto: 'En el esquema del microcemento, ¿cuándo es necesaria la malla?',
    opciones: [
      { id: 'robustez_mecanica', label: 'Cuando necesito realizar robustez (resistencia mecánica)' },
      { id: 'reemplazo_base', label: 'La coloco como reemplazo de la base niveladora' },
      { id: 'nunca', label: 'Nunca es necesaria' },
    ],
  },
  {
    id: 'q2',
    texto: 'En los planos invertidos, ¿qué hay que tener en cuenta?',
    opciones: [
      { id: 'fluidez', label: 'La fluidez de la pintura' },
      { id: 'tixotropia_reologia', label: 'La tixotropía y reología' },
      { id: 'nada', label: 'No hay que tener consideración alguna' },
    ],
  },
  {
    id: 'q3',
    texto: 'Los diluyentes, ¿qué son?',
    opciones: [
      { id: 'vehiculos_aplicacion', label: 'Vehículos necesarios para la aplicación de las pinturas' },
      { id: 'catalizadores', label: 'Son catalizadores' },
      { id: 'innecesarios', label: 'Son innecesarios' },
    ],
  },
  {
    id: 'q4',
    texto: '¿Cuáles son las dos características excluyentes de los epoxis?',
    opciones: [
      { id: 'aplicar_exterior', label: 'Se pueden aplicar en el exterior' },
      { id: 'impermeables', label: 'Son impermeables' },
      { id: 'resistencia_mecanica_quimica', label: 'Poseen resistencia mecánica y química' },
    ],
  },
  {
    id: 'q5',
    texto: '¿Qué es un impregnante?',
    opciones: [
      { id: 'crea_piel', label: 'Crea una piel a la madera' },
      { id: 'protector_poro_sin_piel', label: 'Un protector de maderas que ingresa en el poro sin crear piel' },
      { id: 'plastificante', label: 'Es un plastificante' },
    ],
  },
]

type ToastState = { mensaje: string; tipo: 'error' | 'success' | 'warning' } | null

export default function CharlaForm({ premios }: { premios: Premio[] }) {
  const [respuestas, setRespuestas] = useState<Record<string, string>>({})
  const [toast, setToast] = useState<ToastState>(null)
  const [isPending, startTransition] = useTransition()
  const [enviado, setEnviado] = useState(false)

  const cerrarToast = useCallback(() => setToast(null), [])

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (isPending) return
    for (const p of PREGUNTAS) {
      if (!respuestas[p.id]) {
        return setToast({ tipo: 'error', mensaje: `Respondé la pregunta ${PREGUNTAS.indexOf(p) + 1}.` })
      }
    }
    const data = new FormData(e.currentTarget)
    for (const [k, v] of Object.entries(respuestas)) data.set(k, v)

    startTransition(async () => {
      try {
        const res = await registrarCharla(data)
        if (res.error) setToast({ tipo: 'error', mensaje: res.error })
        else setEnviado(true)
      } catch {
        setToast({ tipo: 'error', mensaje: 'No pudimos confirmar el envío. Verificá tu conexión y volvé a intentar.' })
      }
    })
  }

  if (enviado) {
    return (
      <div className="container public-page">
        <div className="card public-success">
          <p className="eyebrow">Participación registrada</p>
          <h1>¡Trivia enviada!</h1>
          <p>Quedaste registrado. ¡Muchos éxitos!</p>
          <Link href="/" className="text-link">Volver a la agenda →</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="container public-page">
      {toast && <Toast mensaje={toast.mensaje} tipo={toast.tipo} onClose={cerrarToast} />}

      <Link href="/" className="public-back">← Agenda Andrés Merino</Link>

      <div className="card trivia-card">
        <header className="trivia-heading">
          <p className="eyebrow">Andrés Merino · Charla técnica</p>
          <h1>Estudiantes UM</h1>
          <p>Lo que aprendiste, puesto a prueba. Respondé las cinco preguntas y participá por los premios.</p>
        </header>

        {premios.length > 0 && (
          <div className="trivia-prizes" aria-label="Premios">
            {premios.map((p, i) => (
              <div className="trivia-prize" key={i}><small>{p.puesto}</small><strong>{p.nombre}</strong></div>
            ))}
          </div>
        )}

        <div className="trivia-rules">
          <h2>¿Cómo se gana?</h2>
          <p>
            Ganan los que más preguntas acierten. En caso de empate, gana quien respondió más rápido — ¡así que no te demores!
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="trivia-nombre">Nombre y apellido <span className="req">*</span></label>
            <input id="trivia-nombre" name="nombre" required placeholder="María González" autoComplete="name" />
          </div>
          <div className="field">
            <label htmlFor="trivia-email">Email <span className="req">*</span></label>
            <input id="trivia-email" name="email" type="email" required placeholder="maria@email.com" inputMode="email" autoComplete="email" />
          </div>

          <div className="trivia-questions">
            <div className="trivia-progress"><h2>Las preguntas</h2><span aria-live="polite">{Object.keys(respuestas).length} de {PREGUNTAS.length} respondidas</span></div>

            {PREGUNTAS.map((preg, idx) => (
              <fieldset key={preg.id} className="trivia-question" disabled={isPending}>
                <legend>{idx + 1}. {preg.texto}</legend>
                <div className="trivia-options">
                  {preg.opciones.map(op => (
                    <label key={op.id} className={`trivia-option${respuestas[preg.id] === op.id ? ' selected' : ''}`}>
                      <input type="radio" name={preg.id} value={op.id}
                        onChange={() => setRespuestas(prev => ({ ...prev, [preg.id]: op.id }))}
                        checked={respuestas[preg.id] === op.id} />
                      {op.label}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>

          <button type="submit" className="btn btn-primary trivia-submit" disabled={isPending}>
            {isPending ? 'Enviando...' : 'Enviar participación'}
          </button>
        </form>
      </div>
    </div>
  )
}
