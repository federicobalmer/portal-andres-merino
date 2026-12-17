'use client'
import { useEffect, useRef, useState, useTransition } from 'react'
import { ingresarDesafio } from '@/app/actions/desafio'
import { esUUID, type RolDesafio } from '@/lib/desafio-tecnico'

export function Acceso({ rol }: { rol: RolDesafio }) {
  const campo = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [pendiente, iniciar] = useTransition()

  useEffect(() => {
    const invitacion = window.location.hash.slice(1)
    if (campo.current && esUUID(invitacion)) {
      campo.current.value = invitacion
      history.replaceState(history.state, '', window.location.pathname + window.location.search)
    }
  }, [])

  function ingresar(e: React.FormEvent) {
    e.preventDefault()
    const clave = campo.current?.value ?? ''
    setError('')
    iniciar(async () => {
      try {
        const res = await ingresarDesafio(rol, clave)
        if (res.error) setError(res.error)
      } catch { setError('No se pudo verificar la invitación. Volvé a intentarlo.') }
    })
  }

  return <section className="reto-panel reto-acceso">
    <h1>Acceso {rol === 'jurado' ? 'del jurado' : 'de vendedores'}</h1>
    {rol === 'jurado' && <p className="reto-ayuda">Abrí el enlace directo del jurado que te compartieron.</p>}
    <form onSubmit={ingresar}>
      <label htmlFor="clave-interna">Código de invitación</label>
      <input id="clave-interna" ref={campo} type="password" autoComplete="off" required maxLength={64} />
      {error && <p role="alert" className="reto-error">{error}</p>}
      <button className="btn btn-primary" disabled={pendiente}>{pendiente ? 'Ingresando…' : 'Ingresar'}</button>
    </form>
  </section>
}
