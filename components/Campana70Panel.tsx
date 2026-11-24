'use client'
import { useState, useEffect, useCallback } from 'react'
import {
  guardarVendedor70, borrarVendedor70, rankingVentas70, cerrarRankingVentas70,
  listarAntiguedad70, guardarAntiguedad70, borrarAntiguedad70, sortearAntiguedad70, obtenerGanadores70,
} from '@/app/actions/campana70'

type Vendedor = { id: string; nombre: string; sucursal: string | null; litros_2025: number; litros_2026: number; crecimiento?: number }
type Antiguedad = { id: string; nombre: string; area: string | null; fecha_ingreso: string; cupones: number }
type Ganador = { id: string; mecanica: 'ventas' | 'antiguedad'; puesto: number; nombre: string; detalle: Record<string, unknown> }

const fmtPct = (n: number) => (n === Infinity ? '∞' : `${n.toFixed(1)}%`)
const fmtNum = (n: number) => n.toLocaleString('es-AR')
// Formatea YYYY-MM-DD sin pasar por Date (evita corrimientos por huso horario)
const fmtFecha = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s
}

export function Campana70Panel() {
  const [sub, setSub] = useState<'ventas' | 'antiguedad'>('ventas')

  return (
    <div>
      <div className="card" style={{ marginBottom: '1rem', padding: '0.9rem 1.2rem' }}>
        <p style={{ fontSize: '0.85rem', color: 'var(--amp-admin-muted)' }}>
          🎉 <strong>Promoción interna 70 años Andrés Merino</strong>. Vigencia: 7 de agosto al 19 de noviembre de 2026. Cierre y anuncio: 20 de noviembre de 2026.
        </p>
      </div>
      <div className="tabs" style={{ marginBottom: '1rem' }}>
        <button className={`tab${sub === 'ventas' ? ' active' : ''}`} onClick={() => setSub('ventas')}>📈 Ranking de Ventas</button>
        <button className={`tab${sub === 'antiguedad' ? ' active' : ''}`} onClick={() => setSub('antiguedad')}>🎟️ Sorteo por Antigüedad</button>
      </div>
      {sub === 'ventas' ? <RankingVentas /> : <SorteoAntiguedad />}
    </div>
  )
}

function RankingVentas() {
  const [error, setError] = useState('')
  const [vendedores, setVendedores] = useState<Vendedor[]>([])
  const [cargando, setCargando] = useState(true)
  const [form, setForm] = useState({ id: '', nombre: '', sucursal: '', litros_2025: '', litros_2026: '' })
  const [guardando, setGuardando] = useState(false)
  const [ganadores, setGanadores] = useState<Ganador[] | null>(null)
  const [cerrando, setCerrando] = useState(false)

  const cargar = useCallback(() => {
    setCargando(true)
    rankingVentas70().then(r => setVendedores(r.data ?? [])).catch(() => setError('No se pudo cargar el ranking.')).finally(() => setCargando(false))
  }, [])

  useEffect(() => { rankingVentas70().then(r => setVendedores(r.data ?? [])).catch(() => setError('No se pudo cargar el ranking.')).finally(() => setCargando(false)) }, [])
  useEffect(() => {
    obtenerGanadores70().then(r => {
      const v = (r.data ?? []).filter((g: Ganador) => g.mecanica === 'ventas')
      if (v.length) setGanadores(v)
    }).catch(() => setError('No se pudieron consultar los cierres guardados.'))
  }, [])

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setGuardando(true)
    setError('')
    try {
    const res = await guardarVendedor70({
      id: form.id || undefined,
      nombre: form.nombre,
      sucursal: form.sucursal,
      litros_2025: Number(form.litros_2025) || 0,
      litros_2026: Number(form.litros_2026) || 0,
    })
    setGuardando(false)
    if (res.error) return setError(res.error)
    setForm({ id: '', nombre: '', sucursal: '', litros_2025: '', litros_2026: '' })
    cargar()
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo guardar; la edición se conserva.') }
    finally { setGuardando(false) }
  }

  function editar(v: Vendedor) {
    setForm({ id: v.id, nombre: v.nombre, sucursal: v.sucursal ?? '', litros_2025: String(v.litros_2025), litros_2026: String(v.litros_2026) })
  }

  async function borrar(id: string) {
    if (!confirm('¿Borrar este vendedor del ranking?')) return
    try { const res = await borrarVendedor70(id); if (res.error) setError(res.error); else cargar() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo borrar.') }
  }

  async function cerrarRanking() {
    if (!confirm('Esto congela el Top 3 actual como ganadores oficiales. ¿Confirmás el cierre?')) return
    setCerrando(true)
    try {
    const res = await cerrarRankingVentas70()
    setCerrando(false)
    if (res.error) return setError(res.error)
    setGanadores(res.ganadores as unknown as Ganador[])
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo guardar el cierre.') }
    finally { setCerrando(false) }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {error && <p className="alert alert-error" role="alert">{error}</p>}
      {ganadores && (
        <div className="card" style={{ padding: '1.2rem', background: 'var(--amp-admin-warning-bg)', border: '1px solid var(--amp-admin-warning-border)' }}>
          <div style={{ fontWeight: 800, color: 'var(--amp-admin-warning)', marginBottom: '0.6rem' }}>🏆 Ranking cerrado — Ganadores</div>
          <div style={{ display: 'flex', gap: '0.8rem', flexWrap: 'wrap' }}>
            {ganadores.map(g => (
              <div key={g.puesto} style={{ flex: 1, minWidth: 160 }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--amp-admin-warning)', fontWeight: 700 }}>
                  {g.puesto === 1 ? '🥇 1°' : g.puesto === 2 ? '🥈 2°' : '🥉 3°'}
                </div>
                <div style={{ fontWeight: 700 }}>{g.nombre}</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--amp-admin-muted)' }}>
                  {fmtPct(Number(g.detalle.crecimiento))} de crecimiento
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card" style={{ padding: '1.2rem' }}>
        <h3 style={{ marginBottom: '0.8rem', fontSize: '1rem' }}>{form.id ? 'Editar vendedor' : 'Agregar vendedor'}</h3>
        <form onSubmit={guardar} style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="field" style={{ flex: 2, minWidth: 160 }}>
            <label>Nombre</label>
            <input value={form.nombre} onChange={e => setForm(f => ({ ...f, nombre: e.target.value }))} required />
          </div>
          <div className="field" style={{ flex: 1, minWidth: 120 }}>
            <label>Sucursal</label>
            <input value={form.sucursal} onChange={e => setForm(f => ({ ...f, sucursal: e.target.value }))} />
          </div>
          <div className="field" style={{ flex: 1, minWidth: 110 }}>
            <label>Litros 2025</label>
            <input type="number" value={form.litros_2025} onChange={e => setForm(f => ({ ...f, litros_2025: e.target.value }))} />
          </div>
          <div className="field" style={{ flex: 1, minWidth: 110 }}>
            <label>Litros 2026</label>
            <input type="number" value={form.litros_2026} onChange={e => setForm(f => ({ ...f, litros_2026: e.target.value }))} />
          </div>
          <button type="submit" className="btn btn-primary" disabled={guardando}>{form.id ? 'Guardar' : 'Agregar'}</button>
          {form.id && <button type="button" className="btn btn-secondary" onClick={() => setForm({ id: '', nombre: '', sucursal: '', litros_2025: '', litros_2026: '' })}>Cancelar</button>}
        </form>
      </div>

      <div className="card" style={{ padding: '1.2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem' }}>
          <h3 style={{ fontSize: '1rem' }}>Ranking actual ({vendedores.length})</h3>
          <button className="btn btn-primary" onClick={cerrarRanking} disabled={cerrando || !vendedores.length || Boolean(ganadores)}>
            {cerrando ? 'Cerrando...' : '🔒 Cerrar ranking (Top 3)'}
          </button>
        </div>
        {cargando ? <p>Cargando...</p> : !vendedores.length ? <p style={{ color: 'var(--amp-admin-muted)' }}>Sin vendedores cargados.</p> : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--amp-admin-border)' }}>
                  <th style={{ padding: '0.4rem' }}>#</th>
                  <th style={{ padding: '0.4rem' }}>Nombre</th>
                  <th style={{ padding: '0.4rem' }}>Sucursal</th>
                  <th style={{ padding: '0.4rem' }}>Litros 2025</th>
                  <th style={{ padding: '0.4rem' }}>Litros 2026</th>
                  <th style={{ padding: '0.4rem' }}>% Crecimiento</th>
                  <th style={{ padding: '0.4rem' }}></th>
                </tr>
              </thead>
              <tbody>
                {vendedores.map((v, i) => (
                  <tr key={v.id} style={{ borderBottom: '1px solid var(--amp-admin-border)', background: i < 3 ? 'var(--amp-admin-warning-bg)' : undefined }}>
                    <td style={{ padding: '0.4rem' }}>{i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</td>
                    <td style={{ padding: '0.4rem', fontWeight: 600 }}>{v.nombre}</td>
                    <td style={{ padding: '0.4rem' }}>{v.sucursal ?? '-'}</td>
                    <td style={{ padding: '0.4rem' }}>{fmtNum(v.litros_2025)}</td>
                    <td style={{ padding: '0.4rem' }}>{fmtNum(v.litros_2026)}</td>
                    <td style={{ padding: '0.4rem', fontWeight: 700 }}>{fmtPct(v.crecimiento ?? 0)}</td>
                    <td style={{ padding: '0.4rem', display: 'flex', gap: '0.4rem' }}>
                      <button className="btn btn-secondary" style={{ padding: '0.2rem 0.6rem', fontSize: '0.78rem' }} onClick={() => editar(v)}>Editar</button>
                      <button className="btn btn-secondary" style={{ padding: '0.2rem 0.6rem', fontSize: '0.78rem' }} onClick={() => borrar(v.id)}>Borrar</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

function SorteoAntiguedad() {
  const [error, setError] = useState('')
  const [participantes, setParticipantes] = useState<Antiguedad[]>([])
  const [cargando, setCargando] = useState(true)
  const [form, setForm] = useState({ id: '', nombre: '', area: '', fecha_ingreso: '' })
  const [guardando, setGuardando] = useState(false)
  const [sorteando, setSorteando] = useState(false)
  const [resultado, setResultado] = useState<{ ganadores: Antiguedad[]; totalParticipantes: number } | null>(null)

  const cargar = useCallback(() => {
    setCargando(true)
    listarAntiguedad70().then(r => setParticipantes(r.data ?? [])).catch(() => setError('No se pudieron cargar los participantes.')).finally(() => setCargando(false))
  }, [])

  useEffect(() => {
    Promise.all([listarAntiguedad70(), obtenerGanadores70()]).then(([r, historial]) => {
      setParticipantes(r.data ?? [])
      const guardados = (historial.data ?? []).filter(g => g.mecanica === 'antiguedad')
      if (guardados.length) setResultado({ ganadores: guardados.map(g => ({ id: g.id, nombre: g.nombre, area: g.detalle?.area, cupones: g.detalle?.cupones, fecha_ingreso: g.detalle?.fecha_ingreso })), totalParticipantes: r.data?.length ?? 0 })
    }).catch(() => setError('No se pudieron cargar los participantes y sus resultados.')).finally(() => setCargando(false))
  }, [])

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setGuardando(true)
    setError('')
    try {
    const res = await guardarAntiguedad70({ id: form.id || undefined, nombre: form.nombre, area: form.area, fecha_ingreso: form.fecha_ingreso })
    setGuardando(false)
    if (res.error) return setError(res.error)
    setForm({ id: '', nombre: '', area: '', fecha_ingreso: '' })
    cargar()
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo guardar; la edición se conserva.') }
    finally { setGuardando(false) }
  }

  function editar(p: Antiguedad) {
    setForm({ id: p.id, nombre: p.nombre, area: p.area ?? '', fecha_ingreso: p.fecha_ingreso })
  }

  async function borrar(id: string) {
    if (!confirm('¿Borrar este participante?')) return
    try { const res = await borrarAntiguedad70(id); if (res.error) setError(res.error); else cargar() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo borrar.') }
  }

  async function sortear() {
    if (!confirm(`Se van a sortear 3 ganadores entre ${participantes.length} participantes, ponderado por cupones. ¿Confirmás?`)) return
    setSorteando(true)
    try {
    const res = await sortearAntiguedad70()
    setSorteando(false)
    if ('error' in res) return setError(res.error ?? 'No se pudo completar el sorteo.')
    setResultado(res as { ganadores: Antiguedad[]; totalParticipantes: number })
    } catch { setError('No se pudo completar el sorteo. No se revelaron resultados.') }
    finally { setSorteando(false) }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {error && <p className="alert alert-error" role="alert">{error}</p>}
      {resultado && (
        <div className="card" style={{ padding: '1.2rem', background: 'var(--amp-admin-warning-bg)', border: '1px solid var(--amp-admin-warning-border)' }}>
          <div style={{ fontWeight: 800, color: 'var(--amp-admin-warning)', marginBottom: '0.6rem' }}>🏆 Ganadores del sorteo</div>
          <div style={{ display: 'flex', gap: '0.8rem', flexWrap: 'wrap' }}>
            {resultado.ganadores.map((g, i) => (
              <div key={g.id} style={{ flex: 1, minWidth: 160 }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--amp-admin-warning)', fontWeight: 700 }}>
                  {['🥇 1°', '🥈 2°', '🥉 3°'][i]}
                </div>
                <div style={{ fontWeight: 700 }}>{g.nombre}</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--amp-admin-muted)' }}>{g.area ?? '-'} · {g.cupones} cupones</div>
              </div>
            ))}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--amp-admin-muted)', marginTop: '0.6rem' }}>Total participantes: {resultado.totalParticipantes}</div>
        </div>
      )}

      <div className="card" style={{ padding: '1.2rem' }}>
        <h3 style={{ marginBottom: '0.8rem', fontSize: '1rem' }}>{form.id ? 'Editar participante' : 'Agregar participante'}</h3>
        <form onSubmit={guardar} style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="field" style={{ flex: 2, minWidth: 160 }}>
            <label>Nombre</label>
            <input value={form.nombre} onChange={e => setForm(f => ({ ...f, nombre: e.target.value }))} required />
          </div>
          <div className="field" style={{ flex: 1, minWidth: 140 }}>
            <label>Área</label>
            <input value={form.area} onChange={e => setForm(f => ({ ...f, area: e.target.value }))} placeholder="Administración, Maestranza..." />
          </div>
          <div className="field" style={{ flex: 1, minWidth: 150 }}>
            <label>Fecha de ingreso</label>
            <input type="date" value={form.fecha_ingreso} onChange={e => setForm(f => ({ ...f, fecha_ingreso: e.target.value }))} required />
          </div>
          <button type="submit" className="btn btn-primary" disabled={guardando}>{form.id ? 'Guardar' : 'Agregar'}</button>
          {form.id && <button type="button" className="btn btn-secondary" onClick={() => setForm({ id: '', nombre: '', area: '', fecha_ingreso: '' })}>Cancelar</button>}
        </form>
      </div>

      <div className="card" style={{ padding: '1.2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem' }}>
          <h3 style={{ fontSize: '1rem' }}>Participantes ({participantes.length})</h3>
          <button className="btn btn-primary" onClick={sortear} disabled={sorteando || !participantes.length || Boolean(resultado)}>
            {sorteando ? 'Sorteando...' : '🎲 Sortear ganadores'}
          </button>
        </div>
        {cargando ? <p>Cargando...</p> : !participantes.length ? <p style={{ color: 'var(--amp-admin-muted)' }}>Sin participantes cargados.</p> : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--amp-admin-border)' }}>
                  <th style={{ padding: '0.4rem' }}>Nombre</th>
                  <th style={{ padding: '0.4rem' }}>Área</th>
                  <th style={{ padding: '0.4rem' }}>Ingreso</th>
                  <th style={{ padding: '0.4rem' }}>Cupones</th>
                  <th style={{ padding: '0.4rem' }}></th>
                </tr>
              </thead>
              <tbody>
                {participantes.map(p => (
                  <tr key={p.id} style={{ borderBottom: '1px solid var(--amp-admin-border)' }}>
                    <td style={{ padding: '0.4rem', fontWeight: 600 }}>{p.nombre}</td>
                    <td style={{ padding: '0.4rem' }}>{p.area ?? '-'}</td>
                    <td style={{ padding: '0.4rem' }}>{fmtFecha(p.fecha_ingreso)}</td>
                    <td style={{ padding: '0.4rem', fontWeight: 700 }}>{p.cupones}</td>
                    <td style={{ padding: '0.4rem', display: 'flex', gap: '0.4rem' }}>
                      <button className="btn btn-secondary" style={{ padding: '0.2rem 0.6rem', fontSize: '0.78rem' }} onClick={() => editar(p)}>Editar</button>
                      <button className="btn btn-secondary" style={{ padding: '0.2rem 0.6rem', fontSize: '0.78rem' }} onClick={() => borrar(p.id)}>Borrar</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
