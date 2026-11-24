'use client'
import { useState, useTransition, useCallback } from 'react'
import { registrarVenta } from '@/app/actions/sorteos'
import { Toast } from '@/components/Toast'
import Link from 'next/link'

const SUCURSALES = [
  'Bandera (Guaymallén)', 'Brasil (Ciudad)', 'Casino / San Martín 533 (Ciudad)',
  'Catamarca (Ciudad)', 'Colón (Ciudad)', 'Colorshop Godoy Cruz', 'Colorshop San Martín',
  'Ecommerce', 'España (Ciudad)', 'Esquiú / San Martín 2848 (Ciudad)', 'Externo / Digital',
  'Independencia (Las Heras)', 'Lamadrid (Guaymallén)', 'Palmares (Godoy Cruz)',
  'Palmira (San Martín)', 'Paso (Godoy Cruz)', 'Rivadavia', 'Rodeo (Guaymallén)',
  'Rodriguez Peña (Godoy Cruz)', 'San Martín Este (San Martín)', 'Zapata (Ciudad)',
]

type ToastState = { mensaje: string; tipo: 'error' | 'success' | 'warning' } | null

export default function VentasPage() {
  const [toast, setToast] = useState<ToastState>(null)
  const [isPending, startTransition] = useTransition()
  const [enviado, setEnviado] = useState(false)

  const cerrarToast = useCallback(() => setToast(null), [])

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    startTransition(async () => {
      const res = await registrarVenta(data)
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
          <p style={{ color: '#666', marginBottom: '1.5rem' }}>Tu participación fue guardada. ¡Mucha suerte!</p>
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
          <h1 style={{ fontSize: '2rem', fontWeight: 900, color: '#1F3855', marginBottom: '0.3rem' }}>Equipo de Ventas</h1>
          <p style={{ color: '#666', fontSize: '0.95rem' }}>⚽ Registrá tus facturas — cuantas más cargues, más chances tenés</p>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label>Nombre y apellido <span className="req">*</span></label>
            <input name="nombre" required placeholder="Juan García" autoComplete="name" />
          </div>

          <div className="field">
            <label>Sucursal <span className="req">*</span></label>
            <select name="sucursal" required defaultValue="">
              <option value="" disabled>Seleccioná tu sucursal</option>
              {SUCURSALES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          <div className="field">
            <label>Últimos 4 dígitos del comprobante <span className="req">*</span></label>
            <input name="nro_comprobante" required placeholder="2345" inputMode="numeric" maxLength={4} style={{ letterSpacing: '0.3rem', fontSize: '1.4rem', textAlign: 'center' }} />
          </div>

          <div className="field">
            <label>Monto de la venta <span className="req">*</span> <span style={{ fontWeight: 400, color: '#888' }}>(mín. $150.000)</span></label>
            <input name="monto" type="number" required min={150000} placeholder="150000" inputMode="numeric" />
          </div>

          <button type="submit" className="btn btn-primary" disabled={isPending} style={{ width: '100%', marginTop: '0.5rem' }}>
            {isPending ? 'Enviando...' : 'Registrar participación'}
          </button>
        </form>
      </div>
    </div>
  )
}
