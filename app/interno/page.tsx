'use client'
import { useState, useTransition, useEffect, useCallback } from 'react'
import { registrarInterno } from '@/app/actions/sorteos'
import { obtenerEstadoPartidos } from '@/app/actions/partidos'
import { Toast } from '@/components/Toast'
import Link from 'next/link'

const AREAS = ['Administración', 'Depósito', 'Logística', 'RRHH', 'Contabilidad', 'Sistemas', 'Stock', 'Mantenimiento', 'Otro']

const PARTIDOS = [
  { n: 1, prefijo: 'p1', fecha: '16/06', rival: 'Argelia' },
  { n: 2, prefijo: 'p2', fecha: '22/06', rival: 'Austria' },
  { n: 3, prefijo: 'p3', fecha: '27/06', rival: 'Jordania' },
]

type EstadoPartido = { id: string; descripcion: string; bloqueado: boolean; inicio: string }
type ToastState = { mensaje: string; tipo: 'error' | 'success' | 'warning' } | null

export default function InternoPage() {
  // marcadores: { p1_arg, p1_riv, p2_arg, p2_riv, p3_arg, p3_riv }
  const [marc, setMarc] = useState<Record<string, string>>({})
  const [bloqueado, setBloqueado] = useState(false)
  const [toast, setToast] = useState<ToastState>(null)
  const [isPending, startTransition] = useTransition()
  const [enviado, setEnviado] = useState(false)

  useEffect(() => {
    obtenerEstadoPartidos().then((ps: EstadoPartido[]) => {
      const p1 = ps.find(p => p.id === '16-jun')
      if (p1?.bloqueado) setBloqueado(true)
    })
  }, [])

  const cerrarToast = useCallback(() => setToast(null), [])
  const set = (k: string, v: string) => setMarc(m => ({ ...m, [k]: v }))

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const claves = ['p1_arg', 'p1_riv', 'p2_arg', 'p2_riv', 'p3_arg', 'p3_riv']
    if (claves.some(k => marc[k] === undefined || marc[k] === '')) {
      return setToast({ tipo: 'error', mensaje: 'Completá el marcador de los tres partidos.' })
    }
    const data = new FormData(e.currentTarget)
    claves.forEach(k => data.set(k, marc[k]))
    startTransition(async () => {
      const res = await registrarInterno(data)
      if (res.error) setToast({ tipo: 'error', mensaje: res.error })
      else setEnviado(true)
    })
  }

  if (enviado) {
    return (
      <div className="container">
        <div className="card" style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '4rem', marginBottom: '1rem' }}>🎉</div>
          <h2 style={{ fontSize: '1.4rem', marginBottom: '0.5rem' }}>¡Registrado!</h2>
          <p style={{ color: '#666', marginBottom: '1.5rem' }}>Tus 3 pronósticos fueron guardados. ¡Mucha suerte!</p>
          <Link href="/" className="btn btn-secondary" style={{ display: 'block' }}>← Volver al inicio</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="container">
      {toast && <Toast mensaje={toast.mensaje} tipo={toast.tipo} onClose={cerrarToast} />}

      <Link href="/" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: 'white', textDecoration: 'none', fontWeight: 600, fontSize: '0.9rem', marginBottom: '0.8rem', opacity: 0.85 }}>
        ← Volver
      </Link>

      <div className="premios-strip">
        <div className="premio-chip"><span>🥇</span><div><small>1er puesto</small><strong>Camiseta Selección</strong></div></div>
        <div className="premio-chip"><span>🥈</span><div><small>2do puesto</small><strong>$100.000</strong></div></div>
        <div className="premio-chip"><span>🥉</span><div><small>3er puesto</small><strong>$50.000</strong></div></div>
      </div>

      <div className="card">
        <div className="header">
          <h1 style={{ fontSize: '2rem', fontWeight: 900, color: '#1F3855', marginBottom: '0.3rem' }}>Personal Interno</h1>
          <p style={{ color: '#666', fontSize: '0.95rem' }}>🏢 Cargá tus 3 pronósticos de la fase de grupos</p>
        </div>

        {bloqueado ? (
          <div className="alert alert-warning" style={{ textAlign: 'center' }}>
            🔒 La carga de pronósticos ya cerró (comenzó el primer partido). ¡Gracias por participar!
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="field">
              <label>Nombre y apellido <span className="req">*</span></label>
              <input name="nombre" required placeholder="María González" autoComplete="name" />
            </div>

            <div className="field">
              <label>Área de trabajo <span className="req">*</span></label>
              <select name="area" required defaultValue="">
                <option value="" disabled>Seleccioná tu área</option>
                {AREAS.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>

            {PARTIDOS.map(p => (
              <div className="field" key={p.prefijo}>
                <label>Partido {p.n} — {p.fecha} · Argentina vs {p.rival} <span className="req">*</span></label>
                <div className="marcador-grid">
                  <div className="marcador-col">
                    <small>Argentina</small>
                    <input type="number" min={0} max={20} inputMode="numeric"
                      value={marc[`${p.prefijo}_arg`] ?? ''} onChange={e => set(`${p.prefijo}_arg`, e.target.value)} placeholder="0" />
                  </div>
                  <span className="marcador-sep">-</span>
                  <div className="marcador-col">
                    <small>{p.rival}</small>
                    <input type="number" min={0} max={20} inputMode="numeric"
                      value={marc[`${p.prefijo}_riv`] ?? ''} onChange={e => set(`${p.prefijo}_riv`, e.target.value)} placeholder="0" />
                  </div>
                </div>
              </div>
            ))}

            <span className="hint">Cada marcador exacto que aciertes te suma una chance en el sorteo final.</span>

            <button type="submit" className="btn btn-primary" disabled={isPending} style={{ width: '100%', marginTop: '0.5rem' }}>
              {isPending ? 'Enviando...' : 'Registrar mis 3 pronósticos'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
