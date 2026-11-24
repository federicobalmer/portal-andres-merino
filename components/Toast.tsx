'use client'
import { useEffect } from 'react'

type ToastType = 'error' | 'success' | 'warning'

interface ToastProps {
  mensaje: string
  tipo: ToastType
  onClose: () => void
}

export function Toast({ mensaje, tipo, onClose }: ToastProps) {
  useEffect(() => {
    const t = setTimeout(onClose, 4000)
    return () => clearTimeout(t)
  }, [onClose])

  const colores = {
    error:   { bg: '#dc2626', icon: '❌' },
    success: { bg: '#16a34a', icon: '✅' },
    warning: { bg: '#d97706', icon: '⚠️' },
  }
  const { bg, icon } = colores[tipo]

  return (
    <div role={tipo === 'error' ? 'alert' : 'status'} aria-live={tipo === 'error' ? 'assertive' : 'polite'} style={{
      position: 'fixed',
      bottom: '1.5rem',
      left: '50%',
      transform: 'translateX(-50%)',
      background: bg,
      color: 'white',
      padding: '1rem 1.4rem',
      borderRadius: 14,
      boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
      display: 'flex',
      alignItems: 'center',
      gap: '0.7rem',
      zIndex: 9999,
      maxWidth: 'calc(100vw - 2rem)',
      width: 'max-content',
      fontWeight: 600,
      fontSize: '0.95rem',
      animation: 'slideUp 0.25s ease',
    }}>
      <span style={{ fontSize: '1.3rem' }}>{icon}</span>
      <span>{mensaje}</span>
      <button aria-label="Cerrar notificación" onClick={onClose} style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer', fontSize: '1.2rem', marginLeft: '0.5rem', opacity: 0.8, padding: 0 }}>×</button>

      <style>{`
        @keyframes slideUp {
          from { opacity: 0; transform: translateX(-50%) translateY(20px); }
          to   { opacity: 1; transform: translateX(-50%) translateY(0); }
        }
      `}</style>
    </div>
  )
}
