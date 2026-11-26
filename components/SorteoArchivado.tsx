'use client'
import { useEffect, useState } from 'react'
import { obtenerParticipantes, borrarParticipante, actualizarVenta, guardarResultadosOficiales, obtenerResultadosOficiales, sortearInternoPonderado, sortearVentasPodio, sortearCharlaRanking, agregarRedes, sortearRedes, obtenerRedes, estadoArchivoMundial, reabrirArchivoMundial } from '@/app/actions/sorteos'
import { obtenerPremiosCharla, guardarPremiosCharla, type Premio } from '@/app/actions/config'
import { celdaCSV } from '@/lib/exportaciones'
import { EstadisticasVentas } from './EstadisticasVentas'

export type ModuloSorteo = 'ventas' | 'interno' | 'charla' | 'redes'

const TITULOS: Record<ModuloSorteo, string> = {
  ventas: 'Sorteo de ventas',
  interno: 'Sorteo interno',
  redes: 'Sorteo de redes',
  charla: 'Charla UM',
}

const COLUMNAS: Record<ModuloSorteo, string[]> = {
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

function GanadorCard({ label, data, modulo }: { label: string, data: Record<string, unknown>, modulo: ModuloSorteo }) {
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

export default function SorteoArchivado({ modulo }: { modulo: ModuloSorteo }) {
  const [archivoEditable, setArchivoEditable] = useState(false)
  const [cambiandoModo, setCambiandoModo] = useState(true)
  const [errorArchivo, setErrorArchivo] = useState('')
  const [verEstadisticas, setVerEstadisticas] = useState(false)
  const [partido, setPartido] = useState(PARTIDOS_REDES[0].id)

  useEffect(() => {
    let vigente = true
    estadoArchivoMundial().then(editable => { if (vigente) setArchivoEditable(editable) })
      .catch(() => { if (vigente) setErrorArchivo('No se pudo consultar el estado del archivo.') })
      .finally(() => { if (vigente) setCambiandoModo(false) })
    return () => { vigente = false }
  }, [])

  async function cambiarModo() {
    if (cambiandoModo) return
    if (!archivoEditable && !confirm('¿Habilitar la edición de todos los sorteos archivados, incluida la trivia de la Charla UM?')) return
    setCambiandoModo(true)
    setErrorArchivo('')
    try {
      const res = await reabrirArchivoMundial(!archivoEditable)
      if (res.error) setErrorArchivo(res.error)
      else setArchivoEditable(!archivoEditable)
    } catch { setErrorArchivo('No se pudo cambiar el modo del archivo.') }
    finally { setCambiandoModo(false) }
  }

  return (
    <section aria-labelledby="actividad-titulo">
      <div className="admin-archivo-heading">
        <div>
          <h2 id="actividad-titulo">{TITULOS[modulo]}</h2>
          <p className="hint">{modulo === 'charla' ? 'Trivia archivada' : 'Mundial 2026 · Archivo'}</p>
        </div>
        <button className="btn btn-secondary" disabled={cambiandoModo} onClick={cambiarModo}>
          {archivoEditable ? 'Volver a solo lectura' : 'Habilitar edición del archivo'}
        </button>
      </div>
      {errorArchivo && <p className="alert alert-error" role="alert">{errorArchivo}</p>}
      {modulo === 'ventas' && (
        <div className="tabs" role="group" aria-label="Vistas de ventas">
          <button className={`tab${verEstadisticas ? '' : ' active'}`} aria-pressed={!verEstadisticas} onClick={() => setVerEstadisticas(false)}>Participantes</button>
          <button className={`tab${verEstadisticas ? ' active' : ''}`} aria-pressed={verEstadisticas} onClick={() => setVerEstadisticas(true)}>Estadísticas de ventas</button>
        </div>
      )}
      {modulo === 'redes' && (
        <div className="tabs" role="group" aria-label="Partido del sorteo de redes">
          {PARTIDOS_REDES.map(p => <button key={p.id} className={`tab${partido === p.id ? ' active' : ''}`}
            aria-pressed={partido === p.id} onClick={() => setPartido(p.id)}>{p.label}</button>)}
        </div>
      )}
      {verEstadisticas ? <EstadisticasVentas /> : (
        <ParticipantesSorteo key={partido} modulo={modulo} redesPartido={partido} archivoEditable={archivoEditable} />
      )}
    </section>
  )
}

function ParticipantesSorteo({ modulo, redesPartido, archivoEditable }: { modulo: ModuloSorteo; redesPartido: string; archivoEditable: boolean }) {
  const [operando, setOperando] = useState(false)
  const [data, setData] = useState<Record<string, unknown>[]>([])
  const [pagina, setPagina] = useState(0)
  const [cargando, setCargando] = useState(true)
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

  async function operar(accion: () => Promise<{ error?: string; success?: boolean }>, luego?: () => void) {
    if (operando) return
    setOperando(true); setErrorSorteo('')
    try { const res = await accion(); if (res.error) throw new Error(res.error); luego?.() }
    catch (e) { setErrorSorteo(e instanceof Error ? e.message : 'No se pudo completar la operación.') }
    finally { setOperando(false) }
  }

  async function cargar() {
    setCargando(true)
    setSorteoResult(null)
    setErrorSorteo('')
    try {
      const res = modulo === 'redes' ? await obtenerRedes(redesPartido) : await obtenerParticipantes(modulo)
      if ('error' in res && res.error) throw new Error(res.error)
      if (res.data) { setData(res.data as Record<string, unknown>[]); setPagina(0) }
    } catch { setErrorSorteo('No se pudieron actualizar los registros. Conservamos los datos anteriores.') }
    finally { setCargando(false) }
  }

  useEffect(() => {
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
  }, [modulo, redesPartido])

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

  const cols = COLUMNAS[modulo]

  return (
    <>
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

      {errorSorteo && <p className="alert alert-error" role="alert">{errorSorteo}</p>}
      <div className="card">
        {/* Stats */}
        <div className="stats">
          <div className="stat">
            <div className="num">{cargando ? '…' : data.length}</div>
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
              <button className="btn btn-primary" disabled={cargando || guardandoOf || !archivoEditable} onClick={guardarOficiales}>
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

            <button className="btn btn-danger" onClick={handleSortear} disabled={cargando || isPending || !archivoEditable}>
              {isPending ? '🎲 Sorteando...' : '🎲 Sortear ganador'}
            </button>
            <button className="btn btn-success" disabled={cargando || !data.length} onClick={() => exportCSV(data, modulo)}>📥 Exportar CSV</button>
            <button className="btn btn-secondary" onClick={toggleFullscreen}>🖥️ Pantalla completa</button>
            <button className="btn btn-secondary" onClick={cargar}>🔄 Actualizar</button>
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
              Pegá los usuarios de Instagram que acertaron el partido seleccionado, uno por línea (con o sin @). Se ignoran repetidos.
            </p>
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
                  void cargar()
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
                              await operar(() => actualizarVenta(id, { nombre: editVentaVals.nombre.trim(), nro_comprobante: editVentaVals.nro_comprobante.trim(), monto }), () => { setEditVentaId(''); void cargar() })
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
                              await operar(() => borrarParticipante(modulo, id), () => { void cargar() })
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
      </div>
      {data.length > 50 && <nav aria-label="Páginas de participantes" style={{ display: 'flex', gap: 12, justifyContent: 'center', alignItems: 'center' }}>
        <button className="btn btn-secondary" disabled={pagina === 0} onClick={() => setPagina(p => p - 1)}>Anterior</button>
        <span>{pagina + 1} / {Math.ceil(data.length / 50)}</span>
        <button className="btn btn-secondary" disabled={(pagina + 1) * 50 >= data.length} onClick={() => setPagina(p => p + 1)}>Siguiente</button>
      </nav>}
    </>
  )
}
