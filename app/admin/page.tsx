'use client'
import { useState, useEffect } from 'react'
import { obtenerParticipantes, obtenerEstadisticasVentas, borrarParticipante, actualizarVenta, verificarAdmin, guardarResultadosOficiales, obtenerResultadosOficiales, sortearInternoPonderado, sortearVentasPodio, sortearCharlaRanking, agregarRedes, sortearRedes, obtenerRedes } from '@/app/actions/sorteos'
import { obtenerPremiosCharla, guardarPremiosCharla, type Premio } from '@/app/actions/config'
import Image from 'next/image'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { estadoSesionAdmin, cerrarSesionAdmin, estadoArchivoMundial, reabrirArchivoMundial, obtenerActas } from '@/app/actions/sorteos'
import { celdaCSV } from '@/lib/exportaciones'
import { useRouter } from 'next/navigation'

const GestorFormularios = dynamic(() => import('@/components/GestorFormularios').then(m => m.GestorFormularios), { loading: () => <p className="panel-loading" role="status">Cargando eventos…</p> })

type Modulo = 'ventas' | 'interno' | 'charla' | 'redes'
type Vista = 'eventos' | 'mundial'
type OrdenCol = 'ventas' | 'monto'
type Vendedor = { nombre: string; sucursal: string; ventas: number; monto: number }

const COLUMNAS: Record<Modulo, string[]> = {
  ventas: ['nombre', 'sucursal', 'nro_comprobante', 'monto', 'creado_at'],
  interno: ['nombre', 'area', 'm1', 'm2', 'm3', 'creado_at'],
  charla: ['nombre', 'email', 'aciertos', 'creado_at'],
  redes: ['nombre', 'creado_at'],
}

const PARTIDOS_REDES = [
  { id: 'argelia', label: '🇩🇿 Argelia' },
  { id: 'austria', label: '🇦🇹 Austria' },
  { id: 'jordania', label: '🇯🇴 Jordania' },
]

const LABELS: Record<string, string> = {
  nombre: 'Nombre', sucursal: 'Sucursal', nro_comprobante: 'Comprobante',
  monto: 'Monto', partido: 'Partido', resultado: 'Predicción', area: 'Área',
  m1: 'P1 · Argelia', m2: 'P2 · Austria', m3: 'P3 · Jordania',
  apellido: 'Apellido', email: 'Email', respuestas_correctas: 'Aprobó trivia', aciertos: 'Aciertos',
  creado_at: 'Fecha',
}

function formatVal(key: string, val: unknown): string {
  if (key === 'creado_at' && typeof val === 'string') return new Date(val).toLocaleString('es-AR', { hour12: true, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  if (key === 'monto' && typeof val === 'number') return `$${val.toLocaleString('es-AR')}`
  if (key === 'respuestas_correctas') return val ? '✅ Sí' : '❌ No'
  return String(val ?? '-')
}

function exportCSV(data: Record<string, unknown>[], modulo: string) {
  if (!data.length) return
  const cols = Object.keys(data[0])
  const rows = [cols.map(celdaCSV).join(','), ...data.map(row =>
    cols.map(c => celdaCSV(row[c])).join(',')
  )]
  const blob = new Blob([rows.join('\n')], { type: 'text/csv' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${modulo}-${Date.now()}.csv`
  a.click()
}

function GanadorCard({ label, data, modulo }: { label: string, data: Record<string, unknown>, modulo: Modulo }) {
  const esGanador = label === '🏆 GANADOR'
  return (
    <div style={{
      flex: 1, minWidth: 200,
      padding: '1.2rem',
      background: esGanador ? 'var(--amp-admin-warning-bg)' : 'var(--amp-admin-surface)',
      border: `1px solid ${esGanador ? 'var(--amp-admin-warning-border)' : 'var(--amp-admin-border)'}`,
      borderRadius: 12,
      textAlign: 'center',
    }}>
      <div style={{ fontWeight: 700, color: esGanador ? 'var(--amp-admin-warning)' : 'var(--amp-admin-muted)', marginBottom: '0.5rem', fontSize: '0.9rem' }}>{label}</div>
      <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--amp-admin-text)' }}>
        {String(data.nombre ?? '')}
      </div>
      <div style={{ fontSize: '0.82rem', color: 'var(--amp-admin-muted)', marginTop: '0.4rem' }}>
        {modulo === 'ventas' && `${data.sucursal} | ${data.nro_comprobante}`}
        {modulo === 'interno' && `${data.area}`}
        {modulo === 'charla' && `${data.email}`}
      </div>
    </div>
  )
}

export default function AdminPage() {
  const router = useRouter()
  const [archivoEditable, setArchivoEditable] = useState(false)
  const [actas, setActas] = useState<Record<string, unknown>[]>([])
  const [operando, setOperando] = useState(false)
  const [ingresando, setIngresando] = useState(false)
  const [autenticado, setAutenticado] = useState(false)
  const [usuario, setUsuario] = useState('')
  const [password, setPassword] = useState('')
  const [mostrarPassword, setMostrarPassword] = useState(false)
  const [errorAuth, setErrorAuth] = useState('')

  const [vista, setVista] = useState<Vista>('eventos')
  const [mundialTab, setMundialTab] = useState<'sorteos' | 'stats'>('sorteos')
  const [modulo, setModulo] = useState<Modulo>('ventas')
  const [statsTotal, setStatsTotal] = useState(0)
  const [statsRanking, setStatsRanking] = useState<Vendedor[]>([])
  const [ordenCol, setOrdenCol] = useState<OrdenCol>('monto')
  const [agrupacion, setAgrupacion] = useState<'vendedor' | 'sucursal'>('vendedor')
  const [cargandoStats, setCargandoStats] = useState(false)
  const [statsRegistros, setStatsRegistros] = useState<{ nombre: string; sucursal: string; creado_at: string; cantidad: number }[]>([])
  const [grafFiltroTipo, setGrafFiltroTipo] = useState<'todos' | 'sucursal' | 'vendedor'>('todos')
  const [grafFiltroValor, setGrafFiltroValor] = useState('')
  const [data, setData] = useState<Record<string, unknown>[]>([])
  const [pagina, setPagina] = useState(0)
  const [cargando, setCargando] = useState(false)
  // Resultados oficiales (modulo interno): { '16-jun': {arg,riv}, ... }
  const [oficiales, setOficiales] = useState<Record<string, { arg: string; riv: string }>>({})
  const [guardandoOf, setGuardandoOf] = useState(false)
  const [okOf, setOkOf] = useState(false)
  // Charla UM: cantidad de premios + lista de ganadores por ranking
  const [premiosConfig, setPremiosConfig] = useState<Premio[]>([])
  const [guardandoPremios, setGuardandoPremios] = useState(false)
  const [okPremios, setOkPremios] = useState(false)
  const [ganadoresCharla, setGanadoresCharla] = useState<{
    ganadores: Record<string, unknown>[]
    totalParticipantes: number
    totalAprobados: number
  } | null>(null)
  const [sorteoResult, setSorteoResult] = useState<{
    ganador: Record<string, unknown>
    suplente1?: Record<string, unknown> | null
    suplente2?: Record<string, unknown> | null
    total: number
  } | null>(null)
  const [errorSorteo, setErrorSorteo] = useState('')
  const [fase, setFase] = useState<'idle' | 'contando' | 'revelado'>('idle')
  const [countNum, setCountNum] = useState(3)
  const isPending = fase === 'contando'
  const [editVentaId, setEditVentaId] = useState('')
  const [editVentaVals, setEditVentaVals] = useState<{ nombre: string; nro_comprobante: string; monto: string }>({ nombre: '', nro_comprobante: '', monto: '' })
  // Redes: carga masiva de participantes que acertaron, separados por partido
  const [redesTexto, setRedesTexto] = useState('')
  const [agregandoRedes, setAgregandoRedes] = useState(false)
  const [okRedes, setOkRedes] = useState('')
  const [redesPartido, setRedesPartido] = useState('argelia')

  useEffect(() => { estadoSesionAdmin().then(r => setAutenticado(r.ok)).catch(() => setErrorAuth('No se pudo verificar la sesión.')) }, [])
  useEffect(() => {
    if (!autenticado || vista !== 'mundial') return
    Promise.all([estadoArchivoMundial(), obtenerActas()]).then(([abierto, historial]) => { setArchivoEditable(abierto); setActas(historial.data) }).catch(() => setErrorSorteo('No se pudo consultar el archivo.'))
  }, [autenticado, vista])
  async function operar(accion: () => Promise<{ error?: string; success?: boolean }>, luego?: () => void) {
    if (operando) return
    setOperando(true); setErrorSorteo('')
    try { const res = await accion(); if (res.error) throw new Error(res.error); luego?.() }
    catch (e) { setErrorSorteo(e instanceof Error ? e.message : 'No se pudo completar la operación.') }
    finally { setOperando(false) }
  }

  async function login(e: React.FormEvent) {
    e.preventDefault()
    setErrorAuth('')
    setIngresando(true)
    try {
      const res = await verificarAdmin(usuario, password)
      if (res.ok) { setAutenticado(true); setPassword('') }
      else setErrorAuth('Usuario o contraseña incorrectos.')
    } catch { setErrorAuth('No se pudo ingresar. Intentá nuevamente.') }
    finally { setIngresando(false) }
  }

  async function cargarStats() {
    setCargandoStats(true)
    try {
      const res = await obtenerEstadisticasVentas()
      setStatsTotal(res.total); setStatsRanking(res.ranking); setStatsRegistros(res.registros ?? [])
    } catch { setErrorSorteo('No se pudieron actualizar las estadísticas. Conservamos los datos anteriores.') }
    finally { setCargandoStats(false) }
  }

  async function cargar(mod?: Modulo) {
    const m = mod ?? modulo
    setCargando(true)
    setSorteoResult(null)
    setErrorSorteo('')
    try {
      const res = m === 'redes' ? await obtenerRedes(redesPartido) : await obtenerParticipantes(m)
      if ('error' in res && res.error) throw new Error(res.error)
      if (res.data) { setData(res.data as Record<string, unknown>[]); setPagina(0) }
    } catch { setErrorSorteo('No se pudieron actualizar los registros. Conservamos los datos anteriores.') }
    finally { setCargando(false) }
  }

  useEffect(() => {
    if (!autenticado || vista !== 'mundial' || mundialTab !== 'sorteos') return
    let vigente = true
    Promise.all([
      modulo === 'redes' ? obtenerRedes(redesPartido) : obtenerParticipantes(modulo),
      modulo === 'charla' ? obtenerPremiosCharla() : Promise.resolve(null),
      modulo === 'interno' ? obtenerResultadosOficiales() : Promise.resolve(null),
    ]).then(([res, premios, rows]) => {
      if (!vigente) return
      setGanadoresCharla(null); setSorteoResult(null); setFase('idle')
      setData((res.data ?? []) as Record<string, unknown>[])
      setPagina(0)
      setErrorSorteo('error' in res ? res.error ?? '' : '')
      setCargando(false)
      if (premios) setPremiosConfig(premios)
      if (rows) {
        const map: Record<string, { arg: string; riv: string }> = {}
        for (const r of rows) map[r.id] = { arg: r.res_arg ?? '', riv: r.res_riv ?? '' }
        setOficiales(map)
      }
    }).catch(() => {
      if (!vigente) return
      setErrorSorteo('No se pudieron cargar los participantes. Volvé a intentar.')
      setCargando(false)
    })
    return () => { vigente = false }
  }, [modulo, autenticado, vista, mundialTab, redesPartido])
  useEffect(() => {
    if (!autenticado || vista !== 'mundial' || mundialTab !== 'stats') return
    let vigente = true
    obtenerEstadisticasVentas().then(res => {
      if (!vigente) return
      setStatsTotal(res.total); setStatsRanking(res.ranking); setStatsRegistros(res.registros ?? [])
      setCargandoStats(false)
    }).catch(() => { if (vigente) { setCargandoStats(false); setErrorSorteo('No se pudieron cargar las estadísticas.') } })
    return () => { vigente = false }
  }, [vista, mundialTab, autenticado])

  async function handleSortear() {
    if (fase !== 'idle') return // evita reentrada por doble clic
    if (!archivoEditable) return setErrorSorteo('Reabrí explícitamente el archivo antes de sortear.')
    try {
    setSorteoResult(null)
    setGanadoresCharla(null)
    setErrorSorteo('')

    if (modulo === 'charla' && premiosConfig.length < 1) {
      return setErrorSorteo('Agregá al menos un premio antes de sortear.')
    }
    if (modulo === 'redes' && data.length < 1) {
      return setErrorSorteo('Cargá primero los participantes que acertaron.')
    }

    // Lanzo el sorteo y el countdown en paralelo.
    // La charla histórica desempata por orden de envío, no por duración individual.
    const resPromise = (modulo === 'interno'
      ? sortearInternoPonderado()
      : modulo === 'ventas'
      ? sortearVentasPodio()
      : modulo === 'redes'
      ? sortearRedes(redesPartido)
      : sortearCharlaRanking(premiosConfig.length)).catch(() => ({ error: 'No se pudo completar el sorteo. No se revelaron resultados.' }))

    const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
    setFase('contando')
    setCountNum(3); await sleep(1000)
    setCountNum(2); await sleep(1000)
    setCountNum(1); await sleep(1000)

    const res = await resPromise
    if ('error' in res && res.error) {
      setFase('idle')
      setErrorSorteo(res.error)
    } else if ('ganadores' in res) {
      setGanadoresCharla(res as typeof ganadoresCharla)
      setFase('revelado')
    } else if ('ganador' in res) {
      setSorteoResult(res as typeof sorteoResult)
      setFase('revelado')
    } else {
      setFase('idle')
    }
    if (!('error' in res && res.error)) obtenerActas().then(r => setActas(r.data)).catch(() => setErrorSorteo('El acta se guardó, pero no se pudo actualizar su listado.'))
    } catch { setFase('idle'); setErrorSorteo('El sorteo no pudo completarse. Volvé a intentar.') }
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.()
    else document.exitFullscreen?.()
  }

  async function guardarOficiales() {
    setGuardandoOf(true)
    try {
    const payload = ['16-jun', '22-jun', '27-jun']
      .filter(id => oficiales[id]?.arg !== '' && oficiales[id]?.riv !== '')
      .map(id => ({ id, res_arg: Number(oficiales[id].arg), res_riv: Number(oficiales[id].riv) }))
    const res = await guardarResultadosOficiales(payload)
    setGuardandoOf(false)
    if (res.error) { setErrorSorteo(res.error); setOkOf(false) }
    else { setErrorSorteo(''); setOkOf(true); setTimeout(() => setOkOf(false), 3000) }
    } catch { setErrorSorteo('No se pudieron guardar los resultados oficiales.'); setOkOf(false) }
    finally { setGuardandoOf(false) }
  }

  if (!autenticado) {
    return (
      <div className="admin-login">
        <div className="card" style={{ maxWidth: 360, width: '100%' }}>
          <div className="header">
            <p className="eyebrow">Portal</p>
            <Image src="/logo-andres-merino-blanco.svg" alt="Andrés Merino" width={112} height={58} style={{ margin: '0.75rem 0' }} />
            <h1 style={{ fontSize: '1.5rem' }}>Administración</h1>
          </div>
          <form onSubmit={login} style={{ gap: '1rem' }}>
            <div className="field">
              <label htmlFor="admin-usuario">Usuario</label>
              <input id="admin-usuario" type="email" required autoComplete="username" value={usuario} onChange={e => setUsuario(e.target.value)} placeholder="email@ejemplo.com" />
            </div>
            <div className="field">
              <label htmlFor="admin-password">Contraseña</label>
              <div className="admin-password">
                <input id="admin-password" type={mostrarPassword ? 'text' : 'password'} required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
                <button type="button" aria-controls="admin-password" aria-pressed={mostrarPassword} onClick={() => setMostrarPassword(!mostrarPassword)}>{mostrarPassword ? 'Ocultar' : 'Mostrar'}</button>
              </div>
            </div>
            {errorAuth && <div className="alert alert-error" role="alert">{errorAuth}</div>}
            <button type="submit" disabled={ingresando} className="btn btn-primary" style={{ width: '100%' }}>{ingresando ? 'Ingresando…' : 'Ingresar'}</button>
          </form>
          <Link href="/" className="admin-login-back">← Volver a capacitaciones</Link>
        </div>
      </div>
    )
  }

  const cols = COLUMNAS[modulo]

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
    <div className="admin-shell">

      {/* Overlay de sorteo: countdown 3-2-1 + revelación */}
      {fase !== 'idle' && (
        <div className="sorteo-overlay">
          <button className="fs-btn" onClick={toggleFullscreen} title="Pantalla completa">⛶</button>
          {fase === 'contando' ? (
            <div key={countNum} className="countdown-num">{countNum}</div>
          ) : ganadoresCharla ? (
            <div className="reveal-box">
              <div className="reveal-label">🏆 GANADORES — CHARLA UM</div>
              <div className="podio">
                {ganadoresCharla.ganadores.map((g, i) => (
                  <div className="podio-item" key={i}>
                    <span className="podio-medalla">{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '🎁'}</span>
                    <div>
                      <small>Premio {i + 1}</small>
                      <strong>{String(g.nombre ?? '')}</strong>
                      <em>{String(g.email ?? '')} · {Number(g.aciertos ?? 0)}/5 aciertos</em>
                    </div>
                  </div>
                ))}
              </div>
              <div className="reveal-total">
                {ganadoresCharla.totalParticipantes} participantes registrados
              </div>
              <button className="btn btn-secondary" style={{ marginTop: '1.5rem' }} onClick={() => setFase('idle')}>Cerrar</button>
            </div>
          ) : sorteoResult && (
            <div className="reveal-box">
              <div className="reveal-label">{modulo === 'redes' ? `🏆 GANADOR — ${PARTIDOS_REDES.find(p => p.id === redesPartido)?.label ?? ''}` : '🏆 GANADOR'}</div>
              <div className="reveal-nombre">{modulo === 'redes' ? `@${sorteoResult.ganador.nombre ?? ''}` : String(sorteoResult.ganador.nombre ?? '')}</div>
              <div className="reveal-detalle">
                {modulo === 'ventas' && `${sorteoResult.ganador.sucursal} · Comprobante ${sorteoResult.ganador.nro_comprobante}`}
                {modulo === 'interno' && `${sorteoResult.ganador.area ?? ''}${sorteoResult.ganador.aciertosDetalle ? ` · ✅ ${sorteoResult.ganador.aciertosDetalle}` : ''}`}
                {modulo === 'charla' && `${sorteoResult.ganador.email}`}
                {modulo === 'redes' && '🎽 ¡Ganaste una camiseta de la Selección!'}
              </div>

              {modulo !== 'redes' && <div className="reveal-total">{sorteoResult.total} participantes válidos</div>}
              <button className="btn btn-secondary" style={{ marginTop: '1.5rem' }} onClick={() => setFase('idle')}>Cerrar</button>
            </div>
          )}
        </div>
      )}

      <div style={{ maxWidth: 1100, margin: '0 auto' }}>

        {/* Header */}
        <header className="admin-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
            <div><p className="eyebrow">Administración</p><h1>Portal</h1></div>
            <Image src="/logo-andres-merino-blanco.svg" alt="Andrés Merino" width={84} height={43} className="admin-brand-logo" />
          </div>
          <button className="btn btn-secondary" onClick={async () => { try { await cerrarSesionAdmin(); setAutenticado(false); router.push('/') } catch { setErrorSorteo('No se pudo cerrar la sesión. Intentá nuevamente.') } }}>Cerrar sesión</button>
        </header>
        {errorSorteo && <p className="alert alert-error" role="alert">{errorSorteo}</p>}

        <section aria-labelledby="admin-eventos-title">
        <h2 id="admin-eventos-title" className="admin-section-title">Eventos</h2>
        <nav className="tabs" aria-label="Secciones de Eventos">
          <button className={`tab${vista === 'eventos' ? ' active' : ''}`} aria-pressed={vista === 'eventos'} onClick={() => setVista('eventos')}>Inscripciones</button>
          <button className={`tab${vista === 'mundial' ? ' active' : ''}`} aria-pressed={vista === 'mundial'} onClick={() => { if (vista !== 'mundial') { setVista('mundial'); if (mundialTab === 'stats') setCargandoStats(true); else setCargando(true) } }}>Mundial 2026 · Archivo</button>
        </nav>

        {vista === 'eventos' && <GestorFormularios />}

        {/* Archivo Mundial: sub-navegación entre Sorteos y Estadísticas */}
        {vista === 'mundial' && (
          <>
            <div className="card" style={{ marginBottom: '1rem', padding: '0.9rem 1.2rem' }}>
              <p style={{ fontSize: '0.85rem', color: 'var(--amp-admin-muted)' }}>
                🗄️ Archivo de la campaña <strong>Mundial 2026</strong> (finalizada). Se conserva como registro de consulta.
              </p>
              <button className="btn btn-secondary" disabled={operando} onClick={() => { if (archivoEditable || confirm('¿Habilitar modificaciones del archivo? Las inscripciones públicas siguen cerradas.')) void operar(() => reabrirArchivoMundial(!archivoEditable), () => setArchivoEditable(!archivoEditable)) }}>{archivoEditable ? 'Volver a solo lectura' : 'Habilitar edición del archivo'}</button>
              {actas.length > 0 && <details><summary>Actas de resultados guardados</summary>{actas.map(a => <details key={String(a.id)}><summary>{new Date(String(a.creado_at)).toLocaleString('es-AR')} · {String(a.criterio)}</summary><pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{JSON.stringify(a.resultados, null, 2)}</pre></details>)}</details>}
            </div>
            <div className="tabs" style={{ marginBottom: '1rem' }}>
              <button className={`tab${mundialTab === 'sorteos' ? ' active' : ''}`} onClick={() => { if (mundialTab !== 'sorteos') { setMundialTab('sorteos'); setCargando(true) } }}>🎲 Sorteos</button>
              <button className={`tab${mundialTab === 'stats' ? ' active' : ''}`} onClick={() => { if (mundialTab !== 'stats') { setMundialTab('stats'); setCargandoStats(true) } }}>📊 Estadísticas</button>
            </div>
            {mundialTab === 'sorteos' && (
              <div className="tabs" style={{ marginBottom: '1rem' }}>
                {(['ventas', 'interno', 'charla', 'redes'] as Modulo[]).map(m => (
                  <button key={m} className={`tab${modulo === m ? ' active' : ''}`} onClick={() => { if (m !== modulo) { setModulo(m); setCargando(true) } }}>
                    {m === 'ventas' ? '⚽ Ventas' : m === 'interno' ? '🏢 Interno' : m === 'charla' ? '🎓 Charla UM' : '📱 Redes'}
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {/* Vista estadísticas (dentro de Mundial) */}
        {vista === 'mundial' && mundialTab === 'stats' && (
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <h2 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--amp-admin-text)' }}>📊 Estadísticas</h2>
              <button className="btn btn-secondary" onClick={cargarStats}>🔄 Actualizar</button>
            </div>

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
        )}

        {/* Vista sorteo */}
        {vista === 'mundial' && mundialTab === 'sorteos' && <div className="card">
          {/* Stats */}
          <div className="stats">
            <div className="stat">
              <div className="num">{data.length}</div>
              <div className="lbl">Total registrados</div>
            </div>
          </div>

          {/* Resultados Oficiales (solo módulo interno) */}
          {modulo === 'interno' && (
            <div style={{ background: 'var(--amp-admin-warning-bg)', border: '1px solid var(--amp-admin-warning-border)', borderRadius: 10, padding: '1.2rem', marginBottom: '1.2rem' }}>
              <p style={{ fontWeight: 700, marginBottom: '0.3rem', color: 'var(--amp-admin-warning)' }}>🏁 Resultados Oficiales</p>
              <p style={{ fontSize: '0.8rem', color: 'var(--amp-admin-warning)', marginBottom: '0.9rem' }}>
                Cargá el marcador real de cada partido al finalizar. El sorteo asigna 1 chance por cada marcador acertado (máx. 3).
              </p>
              {[
                { id: '16-jun', label: 'P1 · Argentina vs Argelia' },
                { id: '22-jun', label: 'P2 · Argentina vs Austria' },
                { id: '27-jun', label: 'P3 · Argentina vs Jordania' },
              ].map(p => (
                <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.6rem', flexWrap: 'wrap' }}>
                  <span style={{ minWidth: 200, fontSize: '0.85rem', fontWeight: 600, color: 'var(--amp-admin-text)' }}>{p.label}</span>
                  <input type="number" min={0} max={20} placeholder="ARG" style={{ width: 70, textAlign: 'center' }}
                    value={oficiales[p.id]?.arg ?? ''}
                    onChange={e => setOficiales({ ...oficiales, [p.id]: { arg: e.target.value, riv: oficiales[p.id]?.riv ?? '' } })} />
                  <span style={{ fontWeight: 700 }}>-</span>
                  <input type="number" min={0} max={20} placeholder="Riv" style={{ width: 70, textAlign: 'center' }}
                    value={oficiales[p.id]?.riv ?? ''}
                    onChange={e => setOficiales({ ...oficiales, [p.id]: { arg: oficiales[p.id]?.arg ?? '', riv: e.target.value } })} />
                </div>
              ))}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem', marginTop: '0.3rem', flexWrap: 'wrap' }}>
                <button className="btn btn-primary" disabled={guardandoOf || !archivoEditable} onClick={guardarOficiales}>
                  {guardandoOf ? 'Guardando...' : '💾 Guardar resultados'}
                </button>
                {okOf && <span style={{ color: 'var(--amp-admin-success)', fontWeight: 700, fontSize: '0.9rem' }}>✅ Resultados guardados</span>}
              </div>
            </div>
          )}

          {/* Controles de sorteo */}
          <div style={{ background: 'var(--amp-admin-surface)', border: '1px solid var(--amp-admin-border)', borderRadius: 10, padding: '1.2rem', marginBottom: '1.2rem' }}>
            <p style={{ fontWeight: 700, marginBottom: '0.8rem', color: 'var(--amp-admin-text)' }}>⚙️ Configurar sorteo</p>
            <div className="admin-actions">
              {modulo === 'charla' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.85rem', color: 'var(--amp-admin-text)', fontWeight: 600 }}>🎁 Premios a sortear: <strong>{premiosConfig.length || '—'}</strong></span>
                </div>
              )}

              <button className="btn btn-danger" onClick={handleSortear} disabled={isPending || !archivoEditable}>
                {isPending ? '🎲 Sorteando...' : '🎲 Sortear ganador'}
              </button>
              <button className="btn btn-success" onClick={() => exportCSV(data, modulo)}>📥 Exportar CSV</button>
              <button className="btn btn-secondary" onClick={toggleFullscreen}>🖥️ Pantalla completa</button>
              <button className="btn btn-secondary" onClick={() => cargar(modulo)}>🔄 Actualizar</button>
            </div>

            {modulo === 'interno' && (
              <p style={{ fontSize: '0.8rem', color: 'var(--amp-admin-muted)', marginTop: '0.5rem' }}>
                💡 El sorteo es ponderado por aciertos: más marcadores acertados, más chances de ganar la camiseta.
              </p>
            )}
            {modulo === 'charla' && (
              <p style={{ fontSize: '0.8rem', color: 'var(--amp-admin-muted)', marginTop: '0.5rem' }}>
                💡 Ganan los que más preguntas acertaron; a igual cantidad de aciertos, el que envió el formulario primero. Definí la cantidad de premios y tocá Sortear.
              </p>
            )}
          </div>

          {/* Editor de premios (solo charla) */}
          {modulo === 'charla' && (
            <div style={{ background: 'var(--amp-admin-surface)', border: '1px solid var(--amp-admin-border)', borderRadius: 10, padding: '1.2rem', marginBottom: '1.2rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <p style={{ fontWeight: 700, color: 'var(--amp-admin-text)' }}>🏆 Premios (se muestran en el formulario público)</p>
                <button className="btn btn-secondary" style={{ padding: '0.3rem 0.8rem', fontSize: '0.82rem' }}
                  onClick={() => setPremiosConfig([...premiosConfig, { emoji: '🎁', puesto: `${premiosConfig.length + 1}° premio`, nombre: '' }])}>
                  + Agregar premio
                </button>
              </div>
              {premiosConfig.map((p, i) => (
                <div key={i} style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                  <input value={p.emoji} onChange={e => setPremiosConfig(premiosConfig.map((x, j) => j === i ? { ...x, emoji: e.target.value } : x))}
                    style={{ width: 52, textAlign: 'center', fontSize: '1.2rem' }} placeholder="🎁" />
                  <input value={p.puesto} onChange={e => setPremiosConfig(premiosConfig.map((x, j) => j === i ? { ...x, puesto: e.target.value } : x))}
                    style={{ width: 120 }} placeholder="1er premio" />
                  <input value={p.nombre} onChange={e => setPremiosConfig(premiosConfig.map((x, j) => j === i ? { ...x, nombre: e.target.value } : x))}
                    style={{ flex: 1, minWidth: 160 }} placeholder="Nombre del premio" />
                  <button onClick={() => setPremiosConfig(premiosConfig.filter((_, j) => j !== i))}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', opacity: 0.5, fontSize: '1rem' }}>🗑️</button>
                </div>
              ))}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem', marginTop: '0.6rem' }}>
                <button className="btn btn-primary" disabled={guardandoPremios || !archivoEditable} onClick={async () => {
                  setGuardandoPremios(true)
                  setOkPremios(false)
                  try { const res = await guardarPremiosCharla(premiosConfig); if (res.error) setErrorSorteo(res.error); else { setOkPremios(true); setTimeout(() => setOkPremios(false), 2500) } }
                  catch { setErrorSorteo('No se pudieron guardar los premios.') }
                  finally { setGuardandoPremios(false) }
                }}>
                  {guardandoPremios ? 'Guardando...' : '💾 Guardar premios'}
                </button>
                {okPremios && <span style={{ color: 'var(--amp-admin-success)', fontWeight: 700, fontSize: '0.9rem' }}>✅ Guardado</span>}
              </div>
            </div>
          )}

          {modulo === 'ventas' && (
            <div style={{ background: 'var(--amp-admin-surface)', border: '1px solid var(--amp-admin-border)', borderRadius: 10, padding: '0.8rem 1.2rem', marginBottom: '1.2rem' }}>
              <p style={{ fontSize: '0.8rem', color: 'var(--amp-admin-muted)' }}>
                💡 Cada factura es una chance: más ventas cargadas, más chances de ganar la camiseta.
              </p>
            </div>
          )}

          {/* Carga de participantes (solo redes) */}
          {modulo === 'redes' && (
            <div style={{ background: 'var(--amp-admin-surface)', border: '1px solid var(--amp-admin-border)', borderRadius: 10, padding: '1.2rem', marginBottom: '1.2rem' }}>
              <p style={{ fontWeight: 700, color: 'var(--amp-admin-text)', marginBottom: '0.3rem' }}>📱 Cargar usuarios que acertaron</p>
              <p style={{ fontSize: '0.8rem', color: 'var(--amp-admin-muted)', marginBottom: '0.8rem' }}>
                Elegí el partido, después pegá los usuarios de Instagram que acertaron, uno por línea (con o sin @). Se ignoran repetidos.
              </p>
              <div style={{ display: 'flex', gap: '0.4rem', marginBottom: '0.8rem', flexWrap: 'wrap' }}>
                {PARTIDOS_REDES.map(p => (
                  <button key={p.id} type="button" onClick={() => { if (redesPartido !== p.id) { setRedesPartido(p.id); setCargando(true) } }}
                    className={`tab${redesPartido === p.id ? ' active' : ''}`}
                    style={{ flex: '1 1 auto', minWidth: 110 }}>
                    {p.label}
                  </button>
                ))}
              </div>
              <textarea
                value={redesTexto}
                onChange={e => setRedesTexto(e.target.value)}
                placeholder={'@usuario1\n@usuario2\n...'}
                rows={6}
                style={{ width: '100%', padding: '0.6rem', fontSize: '0.9rem', borderRadius: 8, border: '1px solid var(--amp-admin-border)', resize: 'vertical' }}
              />
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem', marginTop: '0.6rem', flexWrap: 'wrap' }}>
                <button className="btn btn-primary" disabled={agregandoRedes || !archivoEditable} onClick={async () => {
                  setAgregandoRedes(true)
                  setOkRedes('')
                  try {
                  const res = await agregarRedes(redesTexto, redesPartido)
                  setAgregandoRedes(false)
                  if (res.error) { setErrorSorteo(res.error) }
                  else {
                    setErrorSorteo('')
                    setRedesTexto('')
                    setOkRedes(`✅ ${res.agregados} cargados`)
                    setTimeout(() => setOkRedes(''), 3000)
                    cargar('redes')
                  }
                  } catch { setErrorSorteo('No se pudieron cargar los participantes de redes.') }
                  finally { setAgregandoRedes(false) }
                }}>
                  {agregandoRedes ? 'Cargando...' : '➕ Agregar participantes'}
                </button>
                {okRedes && <span style={{ color: 'var(--amp-admin-success)', fontWeight: 700, fontSize: '0.9rem' }}>{okRedes}</span>}
              </div>
            </div>
          )}

          {/* Resultado del sorteo */}
          {sorteoResult && (
            <div style={{ marginBottom: '1.5rem' }}>
              <p style={{ fontWeight: 700, color: 'var(--amp-admin-text)', marginBottom: '0.8rem' }}>
                🎉 Resultado del sorteo — {sorteoResult.total} participantes válidos
              </p>
              <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                <GanadorCard label="🏆 GANADOR" data={sorteoResult.ganador} modulo={modulo} />
                {sorteoResult.suplente1 && <GanadorCard label="🥈 1er Suplente" data={sorteoResult.suplente1} modulo={modulo} />}
                {sorteoResult.suplente2 && <GanadorCard label="🥉 2do Suplente" data={sorteoResult.suplente2} modulo={modulo} />}
              </div>
            </div>
          )}

          {errorSorteo && <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{errorSorteo}</div>}

          {/* Tabla */}
          <div className="overflow-x">
            {cargando ? (
              <p style={{ textAlign: 'center', padding: '2rem', color: 'var(--amp-admin-muted)' }}>Cargando...</p>
            ) : data.length === 0 ? (
              <p style={{ textAlign: 'center', padding: '2rem', color: 'var(--amp-admin-muted)' }}>No hay participantes todavía.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    {cols.map(c => <th key={c}>{LABELS[c] ?? c}</th>)}
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {data.slice(pagina * 50, (pagina + 1) * 50).map((row, i) => {
                    const id = String(row.id)
                    const enEdicion = modulo === 'ventas' && editVentaId === id
                    return (
                      <tr key={i}>
                        {cols.map(c => (
                          <td key={c}>
                            {enEdicion && (c === 'nombre' || c === 'nro_comprobante' || c === 'monto') ? (
                              <input
                                value={editVentaVals[c as 'nombre' | 'nro_comprobante' | 'monto']}
                                onChange={e => setEditVentaVals({ ...editVentaVals, [c]: e.target.value })}
                                inputMode={c === 'monto' || c === 'nro_comprobante' ? 'numeric' : undefined}
                                style={{ padding: '0.2rem 0.4rem', fontSize: '0.85rem', width: c === 'monto' ? 110 : c === 'nro_comprobante' ? 70 : 160 }}
                              />
                            ) : (
                              c === 'm1' ? `${row.p1_arg ?? '?'}-${row.p1_riv ?? '?'}`
                              : c === 'm2' ? `${row.p2_arg ?? '?'}-${row.p2_riv ?? '?'}`
                              : c === 'm3' ? `${row.p3_arg ?? '?'}-${row.p3_riv ?? '?'}`
                              : c === 'nombre' && modulo === 'redes' ? `@${row.nombre ?? ''}`
                              : formatVal(c, row[c])
                            )}
                          </td>
                        ))}
                        <td style={{ display: 'flex', gap: '0.3rem' }}>
                          {enEdicion ? (
                            <>
                              <button style={{ background: 'none', border: 'none', cursor: 'pointer' }} title="Guardar" onClick={async () => {
                                const monto = Number(editVentaVals.monto)
                                if (!Number.isFinite(monto) || monto < 1) return
                                await operar(() => actualizarVenta(id, { nombre: editVentaVals.nombre.trim(), nro_comprobante: editVentaVals.nro_comprobante.trim(), monto }), () => { setEditVentaId(''); void cargar(modulo) })
                              }}>💾</button>
                              <button style={{ background: 'none', border: 'none', cursor: 'pointer', opacity: 0.5 }} title="Cancelar" onClick={() => setEditVentaId('')}>✕</button>
                            </>
                          ) : (
                            <>
                              {modulo === 'ventas' && archivoEditable && (
                                <button style={{ background: 'none', border: 'none', cursor: 'pointer' }} title="Editar" onClick={() => {
                                  setEditVentaId(id)
                                  setEditVentaVals({ nombre: String(row.nombre ?? ''), nro_comprobante: String(row.nro_comprobante ?? ''), monto: String(row.monto ?? '') })
                                }}>✏️</button>
                              )}
                              <button disabled={!archivoEditable || operando} aria-label="Borrar registro" style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1rem', opacity: 0.5 }} title="Borrar registro" onClick={async () => {
                                if (!confirm('¿Borrar este registro?')) return
                                await operar(() => borrarParticipante(modulo, id), () => { void cargar(modulo) })
                              }}>🗑️</button>
                            </>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>}
        {vista === 'mundial' && mundialTab === 'sorteos' && data.length > 50 && <nav aria-label="Páginas de participantes" style={{ display: 'flex', gap: 12, justifyContent: 'center', alignItems: 'center' }}>
          <button className="btn btn-secondary" disabled={pagina === 0} onClick={() => setPagina(p => p - 1)}>Anterior</button>
          <span>{pagina + 1} / {Math.ceil(data.length / 50)}</span>
          <button className="btn btn-secondary" disabled={(pagina + 1) * 50 >= data.length} onClick={() => setPagina(p => p + 1)}>Siguiente</button>
        </nav>}
        </section>
      </div>
    </div>
  )
}
