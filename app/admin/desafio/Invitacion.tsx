'use client'
import { useState } from 'react'
import { RUTA_DESAFIO, type RolDesafio } from '@/lib/desafio-tecnico'

export function Invitacion({ rol, clave, equipo }: { rol: RolDesafio; clave: string; equipo?: string }) {
  const [copiado, setCopiado] = useState(false)
  const [manual, setManual] = useState('')
  async function copiar() {
    // El jurado entra con un enlace directo que ya lleva su clave; vendedores, con la invitación en el fragmento.
    const enlace = new URL(rol === 'jurado' ? RUTA_DESAFIO + '/jurado/entrar/' + clave : RUTA_DESAFIO, window.location.origin)
    if (rol === 'vendedores') enlace.hash = clave
    try { await navigator.clipboard.writeText(enlace.href); setCopiado(true) }
    catch { setManual(enlace.href) }
  }
  return <div>
    <h3>{rol === 'jurado' ? 'Jurado · ' + equipo : 'Vendedores'}</h3>
    <p>{rol === 'jurado' ? 'Lee las propuestas anónimas y asigna puntajes.' : 'Ve el caso y envía su propuesta individual.'}</p>
    <button className="btn btn-secondary" onClick={copiar} aria-label={'Copiar invitación de ' + rol}>{rol === 'jurado' ? 'Copiar enlace directo' : 'Copiar invitación'}</button>
    {copiado && <span role="status">Enlace copiado</span>}
    {manual && <label>Copiá este enlace<input readOnly value={manual} onFocus={e => e.target.select()} /></label>}
  </div>
}
