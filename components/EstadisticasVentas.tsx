'use client'
import { useEffect, useState } from 'react'
import { obtenerEstadisticasVentas } from '@/app/actions/sorteos'

type OrdenCol = 'ventas' | 'monto'
type Vendedor = { nombre: string; sucursal: string; ventas: number; monto: number }

export function EstadisticasVentas() {
  const [statsTotal, setStatsTotal] = useState(0)
  const [statsRanking, setStatsRanking] = useState<Vendedor[]>([])
  const [ordenCol, setOrdenCol] = useState<OrdenCol>('monto')
  const [agrupacion, setAgrupacion] = useState<'vendedor' | 'sucursal'>('vendedor')
  const [cargandoStats, setCargandoStats] = useState(true)
  const [statsRegistros, setStatsRegistros] = useState<{ nombre: string; sucursal: string; creado_at: string; cantidad: number }[]>([])
  const [grafFiltroTipo, setGrafFiltroTipo] = useState<'todos' | 'sucursal' | 'vendedor'>('todos')
  const [grafFiltroValor, setGrafFiltroValor] = useState('')
  const [error, setError] = useState('')

  async function cargarStats() {
    setError('')
    setCargandoStats(true)
    try {
      const res = await obtenerEstadisticasVentas()
      setStatsTotal(res.total); setStatsRanking(res.ranking); setStatsRegistros(res.registros ?? [])
    } catch { setError('No se pudieron actualizar las estadísticas. Conservamos los datos anteriores.') }
    finally { setCargandoStats(false) }
  }

  useEffect(() => {
    let vigente = true
    obtenerEstadisticasVentas().then(res => {
      if (!vigente) return
      setStatsTotal(res.total); setStatsRanking(res.ranking); setStatsRegistros(res.registros ?? [])
      setCargandoStats(false)
    }).catch(() => { if (vigente) { setCargandoStats(false); setError('No se pudieron cargar las estadísticas.') } })
    return () => { vigente = false }
  }, [])

  const rankingSucursal = Object.values(
    statsRanking.reduce((acc, v) => {
      if (!acc[v.sucursal]) acc[v.sucursal] = { sucursal: v.sucursal, vendedores: 0, ventas: 0, monto: 0 }
      acc[v.sucursal].vendedores += 1
      acc[v.sucursal].ventas += v.ventas
      acc[v.sucursal].monto += v.monto
      return acc
    }, {} as Record<string, { sucursal: string; vendedores: number; ventas: number; monto: number }>)
  )

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
        <h2 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--amp-admin-text)' }}>Estadísticas de ventas</h2>
        <button className="btn btn-secondary" disabled={cargandoStats} onClick={cargarStats}>Actualizar</button>
      </div>

      {error && <p className="alert alert-error" role="alert">{error}</p>}

      {/* Total recaudado */}
      <div style={{ background: 'var(--amp-admin-surface)', borderRadius: 12, padding: '1.5rem 2rem', marginBottom: '1.5rem', textAlign: 'center' }}>
        <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.85rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.4rem' }}>
          💰 Recaudación total de la campaña
        </p>
        <p style={{ color: 'white', fontSize: '2.4rem', fontWeight: 900, letterSpacing: '-0.02em' }}>
          {cargandoStats ? '...' : `$ ${statsTotal.toLocaleString('es-AR')}`}
        </p>
        <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: '0.8rem', marginTop: '0.3rem' }}>
          {statsRanking.length} vendedores · {statsRanking.reduce((a, v) => a + v.ventas, 0)} ventas registradas
        </p>
      </div>

      {/* Gráfico por día */}
      {!cargandoStats && statsRegistros.length > 0 && (() => {
        const sucursales = Array.from(new Set(statsRegistros.map(r => r.sucursal))).sort()
        const vendedores = Array.from(new Set(statsRegistros.map(r => r.nombre))).sort()
        const filtrados = statsRegistros.filter(r => {
          if (grafFiltroTipo === 'sucursal' && grafFiltroValor) return r.sucursal === grafFiltroValor
          if (grafFiltroTipo === 'vendedor' && grafFiltroValor) return r.nombre === grafFiltroValor
          return true
        })
        const porDia: Record<string, number> = {}
        for (const r of filtrados) {
          const k = r.creado_at.slice(0, 10)
          porDia[k] = (porDia[k] ?? 0) + r.cantidad
        }
        const dias = Object.entries(porDia).sort((a, b) => {
          return a[0].localeCompare(b[0])
        })
        const maxVal = Math.max(1, ...dias.map(d => d[1]))
        return (
          <div style={{ background: 'var(--amp-admin-surface)', border: '1px solid var(--amp-admin-border)', borderRadius: 12, padding: '1.2rem 1.4rem', marginBottom: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem', marginBottom: '1rem' }}>
              <p style={{ fontWeight: 700, color: 'var(--amp-admin-text)', fontSize: '0.95rem' }}>📈 Cupones registrados por día</p>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                <select value={grafFiltroTipo} onChange={e => { setGrafFiltroTipo(e.target.value as typeof grafFiltroTipo); setGrafFiltroValor('') }} style={{ width: 'auto', fontSize: '0.82rem', padding: '0.3rem 0.6rem' }}>
                  <option value="todos">Todos</option>
                  <option value="sucursal">Por sucursal</option>
                  <option value="vendedor">Por vendedor</option>
                </select>
                {grafFiltroTipo === 'sucursal' && (
                  <select value={grafFiltroValor} onChange={e => setGrafFiltroValor(e.target.value)} style={{ width: 'auto', fontSize: '0.82rem', padding: '0.3rem 0.6rem' }}>
                    <option value="">— elegí sucursal —</option>
                    {sucursales.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                )}
                {grafFiltroTipo === 'vendedor' && (
                  <select value={grafFiltroValor} onChange={e => setGrafFiltroValor(e.target.value)} style={{ width: 'auto', fontSize: '0.82rem', padding: '0.3rem 0.6rem' }}>
                    <option value="">— elegí vendedor —</option>
                    {vendedores.map(v => <option key={v} value={v}>{v}</option>)}
                  </select>
                )}
              </div>
            </div>
            {dias.length === 0 ? (
              <p style={{ color: 'var(--amp-admin-muted)', fontSize: '0.85rem' }}>Sin registros para el filtro seleccionado.</p>
            ) : (
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: '0.5rem', height: 130, overflowX: 'auto', paddingBottom: '0.2rem' }}>
                {dias.map(([dia, n]) => (
                  <div key={dia} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.25rem', minWidth: 38 }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--amp-admin-text)' }}>{n}</span>
                    <div title={`${dia}: ${n} cupones`} style={{ width: 26, height: `${Math.max(4, (n / maxVal) * 80)}px`, background: 'var(--amp-admin-chart)', borderRadius: '4px 4px 0 0' }} />
                    <span style={{ fontSize: '0.65rem', color: 'var(--amp-admin-muted)', whiteSpace: 'nowrap' }}>{dia.slice(8, 10)}/{dia.slice(5, 7)}</span>
                  </div>
                ))}
              </div>
            )}
            <p style={{ fontSize: '0.75rem', color: 'var(--amp-admin-muted)', marginTop: '0.6rem' }}>
              {filtrados.reduce((n, r) => n + r.cantidad, 0)} cupones{grafFiltroValor ? ` · ${grafFiltroValor}` : ''}
            </p>
          </div>
        )
      })()}

      {/* Ranking */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem', flexWrap: 'wrap', gap: '0.5rem' }}>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            className={`btn ${agrupacion === 'vendedor' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ padding: '0.4rem 0.9rem', fontSize: '0.82rem' }}
            onClick={() => setAgrupacion('vendedor')}
          >
            🏅 Por vendedor
          </button>
          <button
            className={`btn ${agrupacion === 'sucursal' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ padding: '0.4rem 0.9rem', fontSize: '0.82rem' }}
            onClick={() => setAgrupacion('sucursal')}
          >
            🏢 Por sucursal
          </button>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            className={`btn ${ordenCol === 'ventas' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ padding: '0.4rem 0.9rem', fontSize: '0.82rem' }}
            onClick={() => setOrdenCol('ventas')}
          >
            # Ventas {ordenCol === 'ventas' ? '↓' : ''}
          </button>
          <button
            className={`btn ${ordenCol === 'monto' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ padding: '0.4rem 0.9rem', fontSize: '0.82rem' }}
            onClick={() => setOrdenCol('monto')}
          >
            $ Monto {ordenCol === 'monto' ? '↓' : ''}
          </button>
        </div>
      </div>

      <div className="overflow-x">
        {cargandoStats ? (
          <p style={{ textAlign: 'center', padding: '2rem', color: 'var(--amp-admin-muted)' }}>Cargando...</p>
        ) : statsRanking.length === 0 ? (
          <p style={{ textAlign: 'center', padding: '2rem', color: 'var(--amp-admin-muted)' }}>No hay datos todavía.</p>
        ) : agrupacion === 'sucursal' ? (
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Sucursal</th>
                <th style={{ textAlign: 'right' }}>Vendedores</th>
                <th style={{ textAlign: 'right' }}>Cant. ventas</th>
                <th style={{ textAlign: 'right' }}>Monto acumulado</th>
              </tr>
            </thead>
            <tbody>
              {rankingSucursal
                .sort((a, b) => b[ordenCol] - a[ordenCol])
                .map((s, i) => (
                  <tr key={i}>
                    <td style={{ fontWeight: 700, color: i === 0 ? 'var(--amp-admin-warning)' : i === 1 ? 'var(--amp-admin-muted)' : i === 2 ? 'var(--amp-admin-warning)' : 'var(--amp-admin-text)' }}>
                      {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}
                    </td>
                    <td style={{ fontWeight: 600 }}>{s.sucursal}</td>
                    <td style={{ textAlign: 'right' }}>{s.vendedores}</td>
                    <td style={{ textAlign: 'right', fontWeight: 700 }}>{s.ventas}</td>
                    <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--amp-admin-text)' }}>
                      $ {s.monto.toLocaleString('es-AR')}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        ) : (
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Vendedor</th>
                <th>Sucursal</th>
                <th style={{ textAlign: 'right' }}>Cant. ventas</th>
                <th style={{ textAlign: 'right' }}>Monto acumulado</th>
              </tr>
            </thead>
            <tbody>
              {[...statsRanking]
                .sort((a, b) => b[ordenCol] - a[ordenCol])
                .map((v, i) => (
                  <tr key={i}>
                    <td style={{ fontWeight: 700, color: i === 0 ? 'var(--amp-admin-warning)' : i === 1 ? 'var(--amp-admin-muted)' : i === 2 ? 'var(--amp-admin-warning)' : 'var(--amp-admin-text)' }}>
                      {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}
                    </td>
                    <td style={{ fontWeight: 600 }}>{v.nombre}</td>
                    <td>{v.sucursal}</td>
                    <td style={{ textAlign: 'right', fontWeight: 700 }}>{v.ventas}</td>
                    <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--amp-admin-text)' }}>
                      $ {v.monto.toLocaleString('es-AR')}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
