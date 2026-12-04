'use client'
import { useState, useEffect } from 'react'
import {
  listarFormularios, guardarFormulario, cambiarEstadoFormulario, borrarFormulario, duplicarFormulario,
  obtenerRespuestasFormulario, borrarRespuestaFormulario, actualizarRespuestaFormulario, actualizarCupoFormulario, marcarPresente, confirmarDeEspera, reabrirFormulario,
  agregarInscriptoFormulario,
} from '@/app/actions/formularios'
import { enviarNovedadInscriptos, estadoCorreosFormulario, reintentarCorreosFormulario } from '@/app/actions/email'
import { CAMPOS_FORM, slugify, formatearFechaEvento, fechaCierreLocal, fechaCierreUTC, eventoVigenteEnCartelera, esCapacitacionAnterior, type Formulario, type CampoCustom } from '@/lib/formularios-tipos'
import { estadoInscripcion } from '@/lib/formulario-validacion'
import { celdaCSV } from '@/lib/exportaciones'

type Vista = 'lista' | 'form' | 'inscriptos'

const FORM_VACIO: Partial<Formulario> = {
  titulo: '', descripcion: '', slug: '', campos: ['nombre', 'apellido', 'email'], estado: 'cerrado',
}
const FECHA_INSCRIPCION = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Mendoza', day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

export function GestorFormularios({ listado, onAbrirCharla }: { listado: 'inscripciones' | 'anteriores'; onAbrirCharla: () => void }) {
  const [vista, setVista] = useState<Vista>('lista')
  const [forms, setForms] = useState<Formulario[]>([])
  const [editando, setEditando] = useState<Partial<Formulario>>(FORM_VACIO)
  const [slugManual, setSlugManual] = useState(false)
  const [errorForm, setErrorForm] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [errorOperacion, setErrorOperacion] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [filtroEstado, setFiltroEstado] = useState('todos')
  const [cargandoLista, setCargandoLista] = useState(true)
  const [pagina, setPagina] = useState(0)
  const [correos, setCorreos] = useState<{ pendientes: number; enviados?: number; configurado: boolean } | null>(null)

  async function operar(accion: () => Promise<{ error?: string }>, luego?: () => void) {
    if (ocupado) return
    setOcupado(true); setErrorOperacion('')
    try { const res = await accion(); if (res.error) throw new Error(res.error); luego?.() }
    catch (e) { setErrorOperacion(e instanceof Error ? e.message : 'No se pudo completar la operación.') }
    finally { setOcupado(false) }
  }

  const [activo, setActivo] = useState<Formulario | null>(null)
  const [inscriptos, setInscriptos] = useState<Record<string, unknown>[]>([])
  const [copiado, setCopiado] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [ordenCampo, setOrdenCampo] = useState('apellido')
  const [editId, setEditId] = useState('')
  const [editVals, setEditVals] = useState<Record<string, string>>({})
  // Envío de novedades por mail
  const [mailAbierto, setMailAbierto] = useState(false)
  const [asunto, setAsunto] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [enviandoMail, setEnviandoMail] = useState(false)
  const [mailResultado, setMailResultado] = useState('')
  const [cupoDraft, setCupoDraft] = useState({ habilitado: false, cantidad: '' })
  const [cupoGuardado, setCupoGuardado] = useState(false)
  const [nuevoInscripto, setNuevoInscripto] = useState<Record<string, string> | null>(null)
  const [mensajeAlta, setMensajeAlta] = useState('')

  async function enviarMail() {
    if (!activo) return
    setEnviandoMail(true)
    setMailResultado('')
    try {
      const res = await enviarNovedadInscriptos(activo.id, asunto, mensaje)
      if (res.error) setMailResultado(res.error)
      else { setMailResultado(`Enviado a ${res.enviados} inscriptos`); setAsunto(''); setMensaje('') }
    } catch { setMailResultado('No se pudo enviar la novedad. Intentá nuevamente.') }
    finally { setEnviandoMail(false) }
  }

  async function copiarLink(slug: string) {
    const url = `${window.location.origin}/form/${slug}`
    try {
      await navigator.clipboard.writeText(url)
      setCopiado(slug)
      setTimeout(() => setCopiado(''), 2000)
    } catch { setErrorOperacion('No se pudo copiar el enlace. Podés copiarlo desde el navegador.') }
  }

  function compartirWhatsApp(f: Formulario) {
    const url = `${window.location.origin}/form/${f.slug}`
    const fecha = [formatearFechaEvento(f.fecha_evento), f.hora_evento].filter(Boolean).join(' · ')
    const msg = `¡Te invitamos a *${f.titulo}*!${fecha ? `\n📅 ${fecha}` : ''}${f.lugar_evento ? `\n📍 ${f.lugar_evento}` : ''}\n\nInscribite acá 👉 ${url}`
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener')
  }

  async function cargar() {
    setCargandoLista(true)
    try { const res = await listarFormularios(); if (res.data) setForms(res.data) }
    catch (e) { setErrorOperacion(e instanceof Error ? e.message : 'No se pudieron cargar los eventos.') }
    finally { setCargandoLista(false) }
  }
  useEffect(() => {
    let vigente = true
    listarFormularios().then(res => { if (vigente && res.data) setForms(res.data) }).catch(e => { if (vigente) setErrorOperacion(e instanceof Error ? e.message : 'No se pudieron cargar los eventos.') }).finally(() => { if (vigente) setCargandoLista(false) })
    return () => { vigente = false }
  }, [])

  function nuevo() { setEditando({ ...FORM_VACIO }); setSlugManual(false); setErrorForm(''); setVista('form') }
  function editar(f: Formulario) { setEditando({ ...f }); setSlugManual(true); setErrorForm(''); setVista('form') }

  function setTitulo(t: string) {
    setEditando(e => ({ ...e, titulo: t, slug: slugManual ? e.slug : slugify(t) }))
  }

  function toggleCampo(id: string) {
    const actuales = editando.campos ?? []
    setEditando({ ...editando, campos: actuales.includes(id) ? actuales.filter(c => c !== id) : [...actuales, id] })
  }

  // Campos personalizados
  const custom = editando.campos_custom ?? []
  function setCustom(lista: CampoCustom[]) {
    setEditando({ ...editando, campos_custom: lista })
  }
  function addCampoCustom() {
    setCustom([...custom, { id: '', label: '', tipo: 'text' }])
  }
  function updCampoCustom(i: number, patch: Partial<CampoCustom>) {
    setCustom(custom.map((c, idx) => {
      if (idx !== i) return c
      const merged = { ...c, ...patch }
      // Identificador estable aunque cambie el nombre del campo.
      return { ...merged, id: c.id || `custom-${crypto.randomUUID()}` }
    }))
  }
  function delCampoCustom(i: number) {
    setCustom(custom.filter((_, idx) => idx !== i))
  }

  async function togglePresente(id: string, valor: boolean) {
    await operar(() => marcarPresente(id, valor), () => setInscriptos(rows => rows.map(r => r.id === id ? { ...r, presente: valor } : r)))
  }

  async function descargarQR(slug: string) {
    const url = slug ? `${window.location.origin}/form/${slug}` : `${window.location.origin}/`
    try {
      const { toDataURL } = await import('qrcode')
      const a = document.createElement('a')
      a.href = await toDataURL(url, { width: 800, margin: 4, errorCorrectionLevel: 'M' })
      a.download = `qr-${slug || 'portal'}.png`
      a.click()
    } catch { setErrorOperacion('No se pudo generar el QR. Podés copiar el enlace e intentar de nuevo.') }
  }

  async function toggleEstado(f: Formulario) {
    await operar(() => cambiarEstadoFormulario(f.id, f.estado === 'abierto' ? 'cerrado' : 'abierto'), () => { void cargar() })
  }

  async function eliminar(f: Formulario) {
    if (!confirm(`¿Archivar "${f.titulo}"? Se conservan todos sus inscriptos.`)) return
    await operar(() => borrarFormulario(f.id), () => { void cargar() })
  }

  async function guardar() {
    setGuardando(true)
    setErrorForm('')
    try {
      const res = await guardarFormulario({ ...editando, fecha_cierre: fechaCierreUTC(editando.fecha_cierre) })
      if (res.error) return setErrorForm(res.error)
      await cargar(); setVista('lista')
    } catch (e) { setErrorForm(e instanceof Error ? e.message : 'No se pudo guardar. La edición se conserva.') }
    finally { setGuardando(false) }
  }

  async function verInscriptos(f: Formulario) {
    await operar(async () => {
      const res = await obtenerRespuestasFormulario(f.id)
      setInscriptos((res.data as Record<string, unknown>[]) ?? [])
      setActivo(res.formulario)
      setForms(rows => rows.map(form => form.id === f.id ? { ...res.formulario, confirmados: res.data.filter(r => !r.en_espera).length } : form))
      setCupoDraft({ habilitado: res.formulario.cupo_maximo != null, cantidad: String(res.formulario.cupo_maximo ?? '') })
      setCupoGuardado(false)
      setNuevoInscripto(null); setMensajeAlta(''); setMailAbierto(false); setCorreos(null)
      if (activo?.id !== f.id || vista !== 'inscriptos') {
        setBusqueda(''); setOrdenCampo('apellido'); setPagina(0)
      }
      setEditId(''); setVista('inscriptos')
      if (res.formulario.campos.includes('email') || res.data.some(r => Boolean((r.datos as Record<string, unknown> | null)?.email))) {
        const estado = await estadoCorreosFormulario(f.id)
        if ('pendientes' in estado && typeof estado.pendientes === 'number') setCorreos(estado)
      }
      return {}
    })
  }

  async function guardarInscripto(e: React.FormEvent) {
    e.preventDefault()
    if (!activo || !nuevoInscripto) return
    await operar(async () => {
      const res = await agregarInscriptoFormulario(activo.id, nuevoInscripto)
      if (!('inscripto' in res) || !res.inscripto) return { error: res.error ?? 'No se pudo guardar la inscripción.' }
      const inscripto = res.inscripto
      setInscriptos(rows => [inscripto, ...rows.filter(r => r.id !== inscripto.id)])
      setNuevoInscripto(null)
      setMensajeAlta(res.enEspera ? 'Inscripto agregado a la lista de espera.' : 'Inscripto agregado.')
      setBusqueda(''); setOrdenCampo('apellido'); setPagina(0)
      return {}
    })
  }

  async function guardarLimite(e: React.FormEvent) {
    e.preventDefault()
    if (!activo) return
    await operar(async () => {
      setCupoGuardado(false)
      const res = await actualizarCupoFormulario(activo.id, cupoDraft.habilitado ? Number(cupoDraft.cantidad) : null)
      if (res.error || !res.formulario) return { error: res.error || 'No se pudo guardar el límite.' }
      setActivo(res.formulario)
      setForms(rows => rows.map(form => form.id === activo.id ? { ...res.formulario, confirmados: inscriptos.filter(r => !r.en_espera).length } : form))
      setCupoDraft({ habilitado: res.formulario.cupo_maximo != null, cantidad: String(res.formulario.cupo_maximo ?? '') })
      setCupoGuardado(true)
      return {}
    })
  }

  const dat = (p: Record<string, unknown>) => (p.datos as Record<string, unknown>) ?? {}

  // Inscriptos filtrados (búsqueda) + ordenados (A-Z por campo elegido)
  function inscriptosVisibles(buscar = busqueda) {
    const normalizar = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    const palabras = normalizar(buscar).trim().split(/\s+/).filter(Boolean)
    const lista = palabras.length ? inscriptos.filter(p => {
      const valores = normalizar(Object.values(dat(p)).join(' '))
      return palabras.every(palabra => valores.includes(palabra))
    }) : [...inscriptos]
    if (ordenCampo) {
      const comparar = (a: unknown, b: unknown) => String(a ?? '').localeCompare(String(b ?? ''), 'es', { sensitivity: 'base' })
      lista.sort((a, b) => comparar(dat(a)[ordenCampo], dat(b)[ordenCampo]) ||
        comparar(dat(a)[ordenCampo === 'apellido' ? 'nombre' : 'apellido'], dat(b)[ordenCampo === 'apellido' ? 'nombre' : 'apellido']))
    }
    return lista
  }

  // Iniciar/guardar edición de un inscripto
  function startEdit(p: Record<string, unknown>) {
    const d = dat(p)
    const vals: Record<string, string> = {}
    for (const k of Object.keys(d)) vals[k] = String(d[k] ?? '')
    setEditVals(vals)
    setEditId(String(p.id))
  }
  async function saveEdit() {
    await operar(() => actualizarRespuestaFormulario(editId, editVals), () => {
      setInscriptos(rows => rows.map(r => r.id === editId ? { ...r, datos: editVals } : r)); setEditId('')
    })
  }

  function colsDe(lista: Record<string, unknown>[]) {
    const campos = Array.from(new Set(lista.flatMap(p => Object.keys(dat(p)))))
    return [...['apellido', 'nombre'].filter(c => campos.includes(c)), ...campos.filter(c => c !== 'apellido' && c !== 'nombre')]
  }

  // Inscriptos por día (para el mini-gráfico de barras)
  function porDia() {
    const mapa: Record<string, number> = {}
    for (const p of inscriptos) {
      const d = new Date(String(p.creado_at))
      const k = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
      mapa[k] = (mapa[k] ?? 0) + 1
    }
    return Object.entries(mapa).sort((a, b) => {
      const [da, ma] = a[0].split('/').map(Number)
      const [db, mb] = b[0].split('/').map(Number)
      return ma - mb || da - db
    })
  }

  function exportCSV() {
    const lista = inscriptosVisibles('')
    if (!lista.length || !activo) return
    const cols = colsDe(lista)
    const rows = [cols.map(celdaCSV).join(','), ...lista.map(p => {
      const d = dat(p)
      return cols.map(c => celdaCSV(d[c])).join(',')
    })]
    const blob = new Blob(['﻿' + rows.join('\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${activo.slug}-inscriptos.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }


  async function imprimirInscriptos(modo: 'inscriptos' | 'asistencia') {
    if (!activo) return
    setErrorOperacion('')
    const w = window.open('', '_blank')
    if (!w) { setErrorOperacion('El navegador bloqueó la impresión. Permití ventanas emergentes para este sitio, o descargá el CSV.'); return }
    w.opener = null
    try {
      const { documentoInscriptos } = await import('@/lib/impresion-inscriptos')
      if (w.closed) return
      const documento = documentoInscriptos(activo, inscriptos, modo)
      if (!documento) { w.close(); setErrorOperacion('No hay registros para esta exportación.'); return }
      w.document.open()
      w.document.write(documento)
      w.document.close()
      w.focus()
      const imprimir = () => { if (!w.closed) w.print() }
      if (w.document.readyState === 'complete') imprimir()
      else w.addEventListener('load', imprimir, { once: true })
    } catch {
      if (!w.closed) w.close()
      setErrorOperacion('No se pudo preparar la impresión. Volvé a intentarlo.')
    }
  }

  const base = typeof window !== 'undefined' ? window.location.origin : ''

  // ── Form ──
  if (vista === 'form') {
    return (
      <div className="card event-editor">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.2rem' }}>
          <h2 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--amp-admin-text)' }}>{editando.id ? 'Editar evento' : 'Nuevo evento'}</h2>
          <button className="btn btn-secondary" onClick={() => setVista('lista')}>← Volver</button>
        </div>

        <h3>Datos del evento</h3>
        <div className="field">
          <label htmlFor="evento-titulo">Título del evento <span className="req">*</span></label>
          <input id="evento-titulo" value={editando.titulo ?? ''} onChange={e => setTitulo(e.target.value)} placeholder="Ej: Charla Técnica FAD 2026" />
        </div>

        <div className="field">
          <label htmlFor="evento-descripcion">Descripción</label>
          <input id="evento-descripcion" value={editando.descripcion ?? ''} onChange={e => setEditando({ ...editando, descripcion: e.target.value })} placeholder="Texto que explica el evento" />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem' }}>
          <div className="field">
            <label>Fecha del evento</label>
            <input aria-label="Fecha del evento" type="date" value={editando.fecha_evento ?? ''} onChange={e => setEditando({ ...editando, fecha_evento: e.target.value })} />
          </div>
          <div className="field">
            <label>Hora en Mendoza</label>
            <input aria-label="Hora del evento" type={editando.id && !/^\d{2}:\d{2}$/.test(editando.hora_evento ?? '') && editando.hora_evento ? 'text' : 'time'} value={editando.hora_evento ?? ''} onChange={e => setEditando({ ...editando, hora_evento: e.target.value })} />
          </div>
        </div>

        <div className="field">
          <label>Lugar</label>
          <input aria-label="Lugar del evento" value={editando.lugar_evento ?? ''} onChange={e => setEditando({ ...editando, lugar_evento: e.target.value })} placeholder="Ej: Showroom Andrés Merino, Mendoza" />
        </div>

        <h3>Inscripción</h3>
        <div className="field">
          <label>Campos a completar <span className="req">*</span></label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', marginTop: '0.3rem' }}>
            {CAMPOS_FORM.map(c => {
              const on = (editando.campos ?? []).includes(c.id)
              return (
                <button type="button" key={c.id} aria-pressed={on} onClick={() => toggleCampo(c.id)} className={`tab${on ? ' active' : ''}`}>
                  {on ? '☑' : '☐'} {c.label}
                </button>
              )
            })}
          </div>
          {(editando.campos ?? []).includes('email') && (
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.7rem' }}>
              <input type="checkbox" checked={editando.email_opcional ?? false} onChange={e => setEditando({ ...editando, email_opcional: e.target.checked })} style={{ width: 'auto' }} />
              Email opcional
            </label>
          )}
        </div>

        {/* Campos personalizados */}
        <div className="field">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label>Campos personalizados</label>
            <button type="button" className="btn btn-secondary" style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem' }} onClick={addCampoCustom}>+ Campo</button>
          </div>
          <span className="hint">Agregá tus propios campos (ej: &quot;N° de vendedor&quot;, &quot;Talle de campera&quot;).</span>
          {custom.map((c, i) => (
            <div key={i} style={{ border: '1px solid var(--amp-admin-border)', borderRadius: 8, padding: '0.7rem', marginTop: '0.6rem', background: 'var(--amp-admin-surface)' }}>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <input aria-label={`Nombre del campo ${i + 1}`} value={c.label} onChange={e => updCampoCustom(i, { label: e.target.value })} placeholder={`Nombre del campo ${i + 1}`} />
                <select aria-label={`Tipo del campo ${i + 1}`} value={c.tipo} onChange={e => updCampoCustom(i, { tipo: e.target.value })} style={{ width: 'auto' }}>
                  <option value="text">Texto libre</option>
                  <option value="opciones">Opciones (lista)</option>
                </select>
                <button type="button" className="btn btn-danger" style={{ padding: '0.3rem 0.7rem' }} onClick={() => delCampoCustom(i)}>🗑️</button>
              </div>
              {c.tipo === 'opciones' && (
                <div style={{ marginTop: '0.5rem' }}>
                  <input aria-label={`Opciones del campo ${i + 1}`} value={(c.opciones ?? []).join(', ')}
                    onChange={e => updCampoCustom(i, { opciones: e.target.value.split(',').map(o => o.trim()).filter(Boolean) })}
                    placeholder="Opciones separadas por coma. Ej: S, M, L, XL" />
                  <span className="hint">Separá cada opción con coma.</span>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Cupos y cierre */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem' }}>
          <div className="field">
            <label>Cupo máximo</label>
            <input aria-label="Cupo máximo" type="number" min={1} value={editando.cupo_maximo ?? ''} onChange={e => setEditando({ ...editando, cupo_maximo: e.target.value ? Number(e.target.value) : null })} placeholder="Sin límite" />
            <span className="hint">El público ve «Cupos completados», sin la cantidad.</span>
          </div>
          <div className="field">
            <label>Cierre de inscripción</label>
            <input aria-label="Cierre de inscripción, horario de Mendoza" type="datetime-local" value={fechaCierreLocal(editando.fecha_cierre)} onChange={e => setEditando({ ...editando, fecha_cierre: fechaCierreUTC(e.target.value) })} />
            <span className="hint">Opcional para cerrar antes. El evento se cierra automáticamente 24 h después de su fecha y horario, en Mendoza.</span>
          </div>
        </div>

        <h3>Visibilidad y difusión</h3>
        <div className="field">
          <label htmlFor="evento-enlace">Enlace del evento <span className="req">*</span></label>
          <input id="evento-enlace" value={editando.slug ?? ''} readOnly={Boolean(editando.id)} onChange={e => { setSlugManual(true); setEditando({ ...editando, slug: slugify(e.target.value) }) }} placeholder="evento-fad" />
          <span className="hint">{editando.id ? 'El enlace se conserva para que los QR ya compartidos sigan funcionando.' : <>El link será: {base}/form/<strong>{editando.slug || 'evento-fad'}</strong></>}</span>
        </div>

        <div className="field">
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', cursor: 'pointer' }}>
            <input type="checkbox" checked={editando.mostrar_en_cartelera ?? true} onChange={e => setEditando({ ...editando, mostrar_en_cartelera: e.target.checked })} style={{ width: 'auto' }} />
            Mostrar en la portada pública
          </label>
          <span className="hint">Desactivado: sólo se accede con el enlace compartido, sin código. Cualquier persona que reciba el enlace podrá inscribirse.</span>
        </div>

        <div className="field">
          <label>Código de acceso (opcional)</label>
          <input aria-label="Código de acceso opcional" value={editando.codigo_acceso ?? ''} onChange={e => setEditando({ ...editando, codigo_acceso: e.target.value })} placeholder="Dejá vacío para acceder sin código" />
          <span className="hint">Si ponés un código, la gente tendrá que ingresarlo para ver el formulario (evento privado). Estos no aparecen en la cartelera pública.</span>
        </div>

        <div className="field">
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', cursor: 'pointer' }}>
            <input type="checkbox" checked={Boolean(editando.lista_espera)} onChange={e => setEditando({ ...editando, lista_espera: e.target.checked })} style={{ width: 'auto' }} />
            ⏳ Activar lista de espera cuando se agote el cupo
          </label>
          <span className="hint">Si está activo, al llenarse el cupo la gente igual puede anotarse, pero queda en espera por si se libera un lugar.</span>
        </div>

        <div className="field">
          <label>Estado</label>
          <select aria-label="Estado de inscripción" value={editando.estado ?? 'cerrado'} onChange={e => setEditando({ ...editando, estado: e.target.value })}>
            <option value="abierto">Abierto (recibe registros)</option>
            <option value="cerrado">Cerrado</option>
          </select>
        </div>

        {errorForm && <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{errorForm}</div>}

        <button className="btn btn-primary" disabled={guardando} style={{ width: '100%' }} onClick={guardar}>
          {guardando ? 'Guardando…' : editando.id ? 'Guardar cambios' : editando.estado === 'abierto' ? 'Publicar inscripción' : 'Guardar sin abrir inscripción'}
        </button>
      </div>
    )
  }

  // ── Inscriptos ──
  if (vista === 'inscriptos' && activo) {
    const lista = inscriptosVisibles()
    const cols = colsDe(inscriptos)
    const confirmados = inscriptos.filter(p => !p.en_espera).length
    const presentes = inscriptos.filter(p => p.presente && !p.en_espera).length
    const estado = estadoInscripcion(activo, confirmados)
    const puedeAgregar = estado.tipo === 'abierto' || estado.tipo === 'espera'
    const conEmail = inscriptos.filter(p => Boolean(dat(p).email)).length
    const ultimaPagina = Math.max(0, Math.ceil(lista.length / 50) - 1)
    const paginaActual = Math.min(pagina, ultimaPagina)
    const etiquetaCampo = (c: string) => CAMPOS_FORM.find(campo => campo.id === c)?.label ?? activo.campos_custom?.find(campo => campo.id === c)?.label ?? c.replace(/[_-]/g, ' ')
    const dias = porDia()
    const maxDia = Math.max(1, ...dias.map(d => d[1]))
    return (
      <div className="card inscriptos-panel">
        {errorOperacion && !nuevoInscripto && <p className="alert alert-error" role="alert">{errorOperacion}</p>}
        {activo.archivado && <p className="hint">Consulta histórica. Reabrí el evento para editar inscripciones.</p>}
        <div className="inscriptos-heading">
          <div><h2>{activo.titulo}</h2><p className="hint"><span className={`estado-evento estado-${estado.tipo}`}>{estado.etiqueta}</span></p></div>
          <button className="btn btn-secondary" disabled={ocupado} onClick={() => {
            setForms(rows => rows.map(f => f.id === activo.id ? { ...activo, confirmados } : f))
            setVista('lista')
          }}>← Eventos</button>
        </div>

        <div className="inscriptos-totales" aria-label="Resumen de asistencia" aria-live="polite">
          <span><strong>{confirmados}{activo.cupo_maximo ? ` / ${activo.cupo_maximo}` : ''}</strong> confirmados</span>
          <span><strong>{presentes}</strong> presentes</span>
          {confirmados < inscriptos.length && <span><strong>{inscriptos.length - confirmados}</strong> en espera</span>}
          {busqueda && <span><strong>{lista.length}</strong> coinciden</span>}
        </div>

        <div className="inscriptos-busqueda">
          <input type="search" aria-label="Buscar inscriptos" placeholder="Buscar por apellido o nombre" value={busqueda} onChange={e => { setBusqueda(e.target.value); setPagina(0) }} />
          <select aria-label="Orden de inscriptos" value={ordenCampo} onChange={e => { setOrdenCampo(e.target.value); setPagina(0) }}>
            <option value="apellido">Apellido A–Z</option><option value="nombre">Nombre A–Z</option><option value="">Más recientes</option>
          </select>
        </div>

        <div className="inscriptos-accesos">
          {puedeAgregar && (
            <button id="agregar-inscripto" type="button" className="btn btn-primary" disabled={ocupado} aria-expanded={nuevoInscripto !== null}
              aria-controls={nuevoInscripto ? 'alta-inscripto' : undefined}
              onClick={() => { setNuevoInscripto(nuevoInscripto ? null : {}); setMensajeAlta(''); setErrorOperacion('') }}>Agregar inscripto</button>
          )}
          <details className="inscriptos-menu">
            <summary>Exportar</summary>
            <div className="admin-actions">
              <button className="btn btn-secondary" disabled={!confirmados} onClick={() => imprimirInscriptos('asistencia')}>Lista de asistencia</button>
              <button className="btn btn-secondary" disabled={!inscriptos.length} onClick={() => imprimirInscriptos('inscriptos')}>PDF de inscriptos</button>
              <button className="btn btn-secondary" disabled={!inscriptos.length} onClick={exportCSV}>CSV completo</button>
            </div>
          </details>
          <details className="inscriptos-menu">
            <summary>Herramientas</summary>
            <div className="inscriptos-herramientas">
            <div className="admin-actions">
              <button className="btn btn-secondary" onClick={() => copiarLink(activo.slug)}>{copiado === activo.slug ? 'Copiado' : 'Copiar enlace'}</button>
              <button className="btn btn-secondary" onClick={() => descargarQR(activo.slug)}>Descargar QR</button>
              <button className="btn btn-secondary" disabled={ocupado} onClick={() => verInscriptos(activo)}>Actualizar</button>
              <a className="btn btn-secondary" href={`/form/${activo.slug}`} target="_blank" rel="noopener noreferrer">Ver inscripción</a>
              {conEmail > 0 && <button className="btn btn-secondary" disabled={!correos?.configurado} onClick={() => { setMailAbierto(!mailAbierto); setMailResultado('') }}>Enviar novedad</button>}
            </div>
            {correos && <div className="correo-estado">
              <p className="hint">{correos.configurado ? `${correos.enviados ?? 0} enviados · ${correos.pendientes} pendientes` : `Correo sin configurar · ${correos.pendientes} pendientes. Las inscripciones están guardadas.`}</p>
              {correos.configurado && correos.pendientes > 0 && !activo.archivado && eventoVigenteEnCartelera(activo.fecha_evento, activo.hora_evento) && (
                <button className="btn btn-secondary" disabled={ocupado} onClick={() => {
                  if (!confirm('¿Reintentar hasta 20 confirmaciones pendientes de este evento?')) return
                  void operar(async () => {
                    const resultado = await reintentarCorreosFormulario(activo.id)
                    if (resultado.error) return resultado
                    const estado = await estadoCorreosFormulario(activo.id)
                    if ('pendientes' in estado && typeof estado.pendientes === 'number') setCorreos(estado)
                    return {}
                  })
                }}>Reintentar correos</button>
              )}
            </div>}

        <details className="cupo-panel">
          <summary>Límite de participantes · {activo.cupo_maximo ? `${activo.cupo_maximo} lugares` : 'Sin límite'}</summary>
          <form onSubmit={guardarLimite}>
            <fieldset disabled={ocupado || activo.archivado}>
              <label className="cupo-toggle">
                <input type="checkbox" checked={cupoDraft.habilitado} onChange={e => { setCupoDraft(d => ({ ...d, habilitado: e.target.checked })); setCupoGuardado(false) }} />
                Activar límite de participantes
              </label>
              <div className="cupo-editor">
                {cupoDraft.habilitado && <div className="field">
                  <label htmlFor="limite-participantes">Cantidad máxima</label>
                  <input id="limite-participantes" type="number" inputMode="numeric" min={1} max={2147483647} step={1} required value={cupoDraft.cantidad}
                    onChange={e => { setCupoDraft(d => ({ ...d, cantidad: e.target.value })); setCupoGuardado(false) }} placeholder="Ej.: 30" />
                </div>}
                <button type="submit" className="btn btn-primary">{ocupado ? 'Guardando…' : 'Guardar límite'}</button>
              </div>
              <p className="hint">{cupoDraft.habilitado ? 'Las inscripciones actuales y la configuración de la lista de espera se conservan.' : 'Sin límite de cantidad. Se mantienen el estado y la fecha de cierre del evento.'}</p>
              {cupoDraft.habilitado && cupoDraft.cantidad && Number(cupoDraft.cantidad) > 0 && confirmados >= Number(cupoDraft.cantidad) && <p className="hint">El límite ya está alcanzado: al guardar se marcará como cupo completo.</p>}
            </fieldset>
            {cupoGuardado && <p className="alert alert-success" role="status">Límite actualizado.</p>}
          </form>
        </details>

        {/* Gráfico de inscriptos por día */}
        {dias.length > 1 && (
          <details className="inscriptos-chart">
            <summary>Inscriptos por día</summary>
            <div className="inscriptos-chart-bars">
              {dias.map(([dia, n]) => (
                <div key={dia} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem', minWidth: 34 }}>
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--amp-admin-text)' }}>{n}</span>
                  <div title={`${dia}: ${n}`} style={{ width: 18, height: `${(n / maxDia) * 36}px`, minHeight: 3, background: 'var(--amp-admin-chart)', borderRadius: '3px 3px 0 0' }} />
                  <span style={{ fontSize: '0.65rem', color: 'var(--amp-admin-muted)' }}>{dia}</span>
                </div>
              ))}
            </div>
          </details>
        )}

            </div>
          </details>
        </div>

        {mensajeAlta && <p className="alert alert-success" role="status">{mensajeAlta}</p>}
        {nuevoInscripto && (
          <form id="alta-inscripto" className="inscriptos-alta" aria-label="Agregar inscripto" autoComplete="off" onSubmit={guardarInscripto}>
            <fieldset className="inscriptos-alta-campos" disabled={ocupado}>
              {[...activo.campos.flatMap(id => CAMPOS_FORM.filter(c => c.id === id)), ...(activo.campos_custom ?? [])].map((campo, indice) => {
                const id = `alta-${campo.id}`
                const requerido = campo.id !== 'email' || !activo.email_opcional
                const onChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
                  const valor = e.target.value
                  setNuevoInscripto(prev => prev ? { ...prev, [campo.id]: valor } : prev)
                }
                return (
                  <div className="field" key={campo.id}>
                    <label htmlFor={id}>{campo.label} {!requerido && <span className="hint">(opcional)</span>}</label>
                    {'opciones' in campo && campo.tipo === 'opciones' ? (
                      <select id={id} required={requerido} autoFocus={indice === 0} value={nuevoInscripto[campo.id] ?? ''} onChange={onChange}>
                        <option value="" disabled>Seleccioná una opción</option>
                        {(campo.opciones ?? []).map(op => <option key={op} value={op}>{op}</option>)}
                      </select>
                    ) : (
                      <input id={id} required={requerido} autoFocus={indice === 0} value={nuevoInscripto[campo.id] ?? ''} onChange={onChange}
                        type={campo.id === 'email' ? 'email' : campo.id === 'telefono' ? 'tel' : 'text'}
                        inputMode={campo.id === 'telefono' ? 'tel' : campo.tipo === 'numeric' ? 'numeric' : undefined}
                        maxLength={campo.id === 'email' ? 254 : campo.id === 'telefono' ? 32 : 500} />
                    )}
                  </div>
                )
              })}
            </fieldset>
            {errorOperacion && <p className="alert alert-error" role="alert">{errorOperacion}</p>}
            <div className="admin-actions">
              <button className="btn btn-primary" type="submit" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar inscripción'}</button>
              <button className="btn btn-secondary" type="button" disabled={ocupado} onClick={() => { setNuevoInscripto(null); setErrorOperacion(''); document.getElementById('agregar-inscripto')?.focus() }}>Cancelar</button>
            </div>
          </form>
        )}

        {mailAbierto && (
          <div style={{ background: 'var(--amp-admin-surface)', border: '1px solid var(--amp-admin-border)', borderRadius: 10, padding: '1.2rem', marginBottom: '1.2rem' }}>
            <p style={{ fontWeight: 700, color: 'var(--amp-admin-text)', marginBottom: '0.3rem' }}>✉️ Enviar novedad a los inscriptos</p>
            <p style={{ fontSize: '0.8rem', color: 'var(--amp-admin-muted)', marginBottom: '0.8rem' }}>
              La novedad se envía a los inscriptos con email de este evento.
            </p>
            <div className="field">
              <label>Asunto</label>
              <input value={asunto} onChange={e => setAsunto(e.target.value)} placeholder="Ej: Cambio de horario del evento" />
            </div>
            <div className="field">
              <label>Mensaje</label>
              <textarea value={mensaje} onChange={e => setMensaje(e.target.value)} rows={6}
                placeholder="Escribí la novedad..." style={{ padding: '0.75rem 1rem', border: '1px solid var(--amp-admin-border)', borderRadius: 8, fontSize: '1rem', fontFamily: 'inherit', resize: 'vertical' }} />
            </div>
            <div style={{ display: 'flex', gap: '0.8rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <button className="btn btn-primary" disabled={enviandoMail} onClick={enviarMail}>
                {enviandoMail ? 'Enviando...' : '📤 Enviar a todos'}
              </button>
              <button className="btn btn-secondary" onClick={() => setMailAbierto(false)}>Cancelar</button>
              {mailResultado && <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>{mailResultado}</span>}
            </div>
          </div>
        )}

        <div className="overflow-x inscriptos-scroll" role="region" aria-label="Lista de inscriptos" tabIndex={0}>
          {inscriptos.length === 0 ? (
            <p style={{ textAlign: 'center', padding: '2rem', color: 'var(--amp-admin-muted)' }}>Todavía no hay inscriptos.</p>
          ) : lista.length === 0 ? (
            <p style={{ textAlign: 'center', padding: '2rem', color: 'var(--amp-admin-muted)' }}>Sin coincidencias para &quot;{busqueda}&quot;.</p>
          ) : (
            <table className="inscriptos-table" role="table">
              <thead role="rowgroup">
                <tr role="row">
                  <th scope="col" className="inscriptos-identidad">Inscripto</th>
                  <th scope="col" className="inscriptos-checkin">Check-in</th>
                  {cols.map(c => <th scope="col" key={c}>{etiquetaCampo(c)}</th>)}
                  <th scope="col" className="inscriptos-fecha">Fecha de inscripción</th>
                  <th scope="col" className="inscriptos-acciones">Acciones</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {lista.slice(paginaActual * 50, (paginaActual + 1) * 50).map((p) => {
                  const d = dat(p)
                  const id = String(p.id)
                  const enEdicion = editId === id
                  const presente = Boolean(p.presente)
                  const espera = Boolean(p.en_espera)
                  const persona = [d.nombre, d.apellido].filter(Boolean).join(' ') || 'este inscripto'
                  const fecha = p.creado_at ? new Date(String(p.creado_at)) : null
                  const fechaValida = fecha && Number.isFinite(fecha.getTime()) ? fecha : null
                  return (
                    <tr key={id} role="row" className={enEdicion ? 'inscripto-editando' : undefined} style={espera ? { background: 'var(--amp-admin-warning-bg)' } : presente ? { background: 'var(--amp-admin-success-bg)' } : undefined}>
                      <td className="inscriptos-identidad" role="cell">
                        <strong>{[d.apellido, d.nombre].filter(Boolean).join(', ') || String(d.email || 'Inscripto')}</strong>
                        {espera && <small>En lista de espera</small>}
                      </td>
                      <td className="inscriptos-checkin" role="cell">
                        {espera ? (
                          <button disabled={ocupado || activo.archivado} onClick={() => operar(() => confirmarDeEspera(id), () => setInscriptos(rows => rows.map(r => r.id === id ? { ...r, en_espera: false } : r)))}
                            className="checkin-toggle is-waiting" aria-label={`Confirmar cupo de ${persona}`}>
                            Confirmar cupo
                          </button>
                        ) : (
                          <button disabled={ocupado || activo.archivado} onClick={() => togglePresente(id, !presente)}
                            className={`checkin-toggle${presente ? ' is-present' : ''}`}
                            aria-pressed={presente} aria-label={`${presente ? 'Quitar presencia de' : 'Marcar presente a'} ${persona}`}>
                            <span aria-hidden="true" className="checkin-mark">{presente ? '✓' : ''}</span>
                            {presente ? 'Presente' : 'Marcar'}
                          </button>
                        )}
                      </td>
                      {cols.map(c => (
                        <td key={c} role="cell" data-label={etiquetaCampo(c)} className={c === 'nombre' || c === 'apellido' ? 'inscriptos-nombre' : 'inscriptos-dato'}>
                          {enEdicion
                            ? <input aria-label={`${etiquetaCampo(c)} de ${persona}`} value={editVals[c] ?? ''} onChange={e => setEditVals({ ...editVals, [c]: e.target.value })} />
                            : String(d[c] ?? '-')}
                        </td>
                      ))}
                      <td className="inscriptos-fecha" role="cell">
                        {fechaValida ? <time dateTime={fechaValida.toISOString()}>{FECHA_INSCRIPCION.format(fechaValida)}</time> : '—'}
                      </td>
                      <td className="inscriptos-acciones" role="cell">
                        <div className="inscriptos-row-actions">
                        {enEdicion ? (
                          <>
                            <button disabled={ocupado} aria-label="Guardar inscripción" className="btn btn-success" onClick={saveEdit}>Guardar</button>
                            <button disabled={ocupado} aria-label="Cancelar edición" className="btn btn-secondary" onClick={() => setEditId('')}>Cancelar</button>
                          </>
                        ) : (
                            <details className="inscriptos-acciones-menu">
                              <summary aria-label={`Acciones de ${persona}`}>Más</summary>
                            <button disabled={ocupado || activo.archivado} aria-label={`Editar inscripción de ${persona}`} className="btn btn-secondary" title="Editar inscripción" onClick={() => startEdit(p)}>
                              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="m16 3 5 5-12 12-6 1 1-6Z"/><path d="m14 5 5 5"/></svg>
                              Editar
                            </button>
                            <button className="btn btn-danger inscriptos-delete" title="Eliminar inscripción"
                              disabled={ocupado || activo.archivado} aria-label={`Eliminar inscripción de ${persona}`} onClick={() => { if (confirm(`¿Eliminar la inscripción de ${persona}? Esta acción no se puede deshacer.`)) void operar(() => borrarRespuestaFormulario(id), () => setInscriptos(rows => rows.filter(r => r.id !== id))) }}>
                              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></svg>
                            </button>
                            </details>
                        )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
        {ultimaPagina > 0 && <nav aria-label="Páginas de inscriptos" className="admin-actions inscriptos-paginas"><button className="btn btn-secondary" disabled={paginaActual === 0} onClick={() => setPagina(paginaActual - 1)}>Anterior</button><span>{paginaActual + 1} / {ultimaPagina + 1}</span><button className="btn btn-secondary" disabled={paginaActual >= ultimaPagina} onClick={() => setPagina(paginaActual + 1)}>Siguiente</button></nav>}
      </div>
    )
  }

  const anteriores = listado === 'anteriores'
  const ahora = new Date()
  const visibles = forms.filter(f => esCapacitacionAnterior(f, ahora) === anteriores)
    .map(f => ({ f, estado: estadoInscripcion(f, f.confirmados ?? 0, ahora) }))
    .filter(({ estado }) => filtroEstado === 'todos' || (filtroEstado === 'vigente' ? estado.tipo !== 'cerrado' && estado.tipo !== 'archivado' : estado.tipo === filtroEstado))
  const mostrarCharla = anteriores && filtroEstado !== 'cerrado'
  return (
    <div className="card">
      <div className="event-manager-heading">
        <h2>{anteriores ? 'Capacitaciones anteriores' : 'Inscripciones'}</h2>
        {!anteriores && <button className="btn btn-primary" onClick={nuevo}>Nuevo evento</button>}
      </div>
      {errorOperacion && <p className="alert alert-error" role="alert">{errorOperacion}</p>}
      <div className="admin-opciones event-manager-tools">
        <select aria-label="Filtrar por estado" value={filtroEstado} onChange={e => setFiltroEstado(e.target.value)}>
          <option value="todos">Todos los estados</option>
          {anteriores ? <option value="archivado">Archivadas</option> : <option value="vigente">Vigentes</option>}
          <option value="cerrado">Inscripciones cerradas</option>
        </select>
        <button className="btn btn-secondary" disabled={ocupado} onClick={cargar}>Actualizar</button>
        {!anteriores && <button className="btn btn-secondary" onClick={() => descargarQR('')}>QR del portal</button>}
      </div>
      {cargandoLista && <p className="panel-loading" role="status">Cargando eventos…</p>}
      {!cargandoLista && !visibles.length && !mostrarCharla && <p className="hint">No hay eventos en esta sección.</p>}
      <div className="event-manager-grid">
          {visibles.map(({ f, estado }) => <article className="event-manager-card" key={f.id}>
            <div><span className={`estado-evento estado-${estado.tipo}`}>{estado.etiqueta}</span>{(f.codigo_acceso || f.mostrar_en_cartelera === false) && <small className="hint"> · {f.codigo_acceso ? 'Con código' : 'Sólo por enlace'}</small>}
              <h3>{f.titulo}</h3><p>{formatearFechaEvento(f.fecha_evento) || 'Sin fecha definida'}{f.hora_evento ? ` · ${f.hora_evento}` : ''}</p>
              <p>{f.confirmados ?? 0}{f.cupo_maximo ? ` / ${f.cupo_maximo}` : ''} confirmados</p>
            </div>
            <div className="event-manager-actions">
              <button className="btn btn-primary" disabled={ocupado} onClick={() => verInscriptos(f)}>Inscriptos</button>
              <button className="btn btn-secondary" onClick={() => compartirWhatsApp(f)}>Compartir</button>
              <details><summary>Más opciones</summary><div>
                <button className="btn btn-secondary" onClick={() => copiarLink(f.slug)}>{copiado === f.slug ? 'Copiado' : 'Copiar enlace'}</button>
                <button className="btn btn-secondary" onClick={() => descargarQR(f.slug)}>Descargar QR</button>
                {f.archivado ? <button className="btn btn-secondary" disabled={ocupado} onClick={() => operar(() => reabrirFormulario(f.id), () => { void cargar() })}>Reabrir para editar</button> : <>
                  <button className="btn btn-secondary" disabled={ocupado} onClick={() => editar(f)}>Editar</button>
                  <button className="btn btn-secondary" disabled={ocupado} onClick={() => toggleEstado(f)}>{f.estado === 'abierto' ? 'Cerrar inscripción' : 'Abrir inscripción'}</button>
                  <button className="btn btn-secondary" disabled={ocupado} onClick={() => eliminar(f)}>Archivar</button>
                </>}
                <button className="btn btn-secondary" disabled={ocupado} onClick={() => operar(() => duplicarFormulario(f.id), () => { void cargar() })}>Duplicar</button>
              </div></details>
            </div>
          </article>)}
          {mostrarCharla && <article className="event-manager-card">
            <div><span className="estado-evento estado-archivado">Trivia archivada</span><h3>Charla UM</h3></div>
            <div className="event-manager-actions"><button className="btn btn-primary" onClick={onAbrirCharla}>Ver trivia</button></div>
          </article>}
      </div>
    </div>
  )
}
