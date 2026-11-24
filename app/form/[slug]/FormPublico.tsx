'use client'
import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { obtenerFormularioPorSlug, registrarFormulario, validarCodigoFormulario } from '@/app/actions/formularios'
import { CAMPOS_FORM, formatearFechaEvento, type Formulario } from '@/lib/formularios-tipos'

export default function FormPublico({ slug, inicial }: { slug: string; inicial: Awaited<ReturnType<typeof obtenerFormularioPorSlug>> }) {
  const [form, setForm] = useState<Formulario | null>('formulario' in inicial ? inicial.formulario ?? null : null)
  const errorCarga = 'error' in inicial ? inicial.error : ''
  const [valores, setValores] = useState<Record<string, string>>({})
  const [errorEnvio, setErrorEnvio] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [enviado, setEnviado] = useState(false)
  const [enEspera, setEnEspera] = useState('enEspera' in inicial && Boolean(inicial.enEspera))
  const [quedoEnEspera, setQuedoEnEspera] = useState(false)
  // Código de acceso (eventos privados)
  const [requiereCodigo, setRequiereCodigo] = useState('requiereCodigo' in inicial && Boolean(inicial.requiereCodigo))
  const tituloPrevio = 'titulo' in inicial ? inicial.titulo : 'Evento privado'
  const [codigo, setCodigo] = useState('')
  const [validandoCodigo, setValidandoCodigo] = useState(false)
  const [errorCodigo, setErrorCodigo] = useState('')

  const set = (k: string, v: string) => {
    setErrorEnvio('')
    setValores(s => ({ ...s, [k]: v }))
  }
  const marca = <div className="registration-brand">
    <p className="public-portal-title">Portal</p>
    <Image src="/logo-andres-merino-blanco.svg" alt="Andrés Merino" width={108} height={56} preload />
  </div>

  async function validarCodigo(e: React.FormEvent) {
    e.preventDefault()
    setValidandoCodigo(true)
    setErrorCodigo('')
    try {
      const res = await validarCodigoFormulario(slug, codigo)
      if ('formulario' in res && res.formulario) {
        setForm(res.formulario); setEnEspera(Boolean(res.enEspera)); setRequiereCodigo(false)
      } else {
        setErrorCodigo(res.error || 'Código incorrecto.')
      }
    } catch {
      setErrorCodigo('No pudimos verificar el código. Volvé a intentar.')
    } finally {
      setValidandoCodigo(false)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form || enviando) return
    setEnviando(true)
    setErrorEnvio('')
    try {
      const res = await registrarFormulario(form.id, valores, codigo)
      if (res.error) return setErrorEnvio(res.error)
      setQuedoEnEspera(Boolean(res.enEspera))
      setEnviado(true)
    } catch {
      setErrorEnvio('No pudimos confirmar el envío. Verificá tu conexión y volvé a intentar.')
    } finally {
      setEnviando(false)
    }
  }

  if (requiereCodigo && !form) {
    return (
      <div className="container public-page registration-page">
        <div className="card form-publico">
          <div className="form-hero">
            {marca}
            <h1>{tituloPrevio}</h1>
            <p className="form-desc">Este evento es privado. Ingresá el código de acceso para continuar.</p>
          </div>
          <form onSubmit={validarCodigo} style={{ padding: '1.6rem 1.5rem 1.8rem' }}>
            <div className="field">
              <label htmlFor="codigo-evento">Código de acceso <span className="req">*</span></label>
              <input id="codigo-evento" value={codigo} onChange={e => { setCodigo(e.target.value); setErrorCodigo('') }} autoFocus
                style={{ textAlign: 'center', fontSize: '1.3rem', letterSpacing: '0.15rem', fontWeight: 700 }} />
            </div>
            {errorCodigo && <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{errorCodigo}</div>}
            <button type="submit" className="btn btn-primary" disabled={validandoCodigo} style={{ width: '100%' }}>
              {validandoCodigo ? 'Verificando...' : 'Acceder'}
            </button>
          </form>
        </div>
      </div>
    )
  }

  if (errorCarga || !form) {
    const estado = 'estado' in inicial ? inicial.estado : null
    const detalle = 'detalle' in inicial ? inicial.detalle : errorCarga
    const info = [
      'fecha' in inicial ? formatearFechaEvento(inicial.fecha) : '',
      'hora' in inicial ? inicial.hora : '',
      'lugar' in inicial ? inicial.lugar : '',
    ].filter(Boolean).join(' · ')
    return (
      <div className="container public-page registration-page">
        <div className="card public-success registration-status">
          {marca}
          {'titulo' in inicial && inicial.titulo && <p className="eyebrow">{inicial.titulo}</p>}
          <h1>{estado || 'Inscripción no disponible'}</h1>
          {detalle && <p>{detalle}</p>}
          {info && <p>{info}</p>}
          {!estado && <button className="btn btn-primary" onClick={() => window.location.reload()}>Reintentar</button>}
          {'privado' in inicial && inicial.privado === false && <Link href="/" className="text-link">Ver próximas capacitaciones →</Link>}
        </div>
      </div>
    )
  }

  if (enviado) {
    return (
      <div className="container public-page registration-page">
        <div className="card public-success registration-status" role="status">
          {marca}
          <p className="eyebrow">{quedoEnEspera ? 'Lista de espera' : 'Registro confirmado'}</p>
          <h1>
            {quedoEnEspera ? 'Quedaste en lista de espera' : '¡Ya estás inscripto!'}
          </h1>
          <p>
            {quedoEnEspera
              ? 'Tu registro quedó en espera; todavía no tenés un lugar confirmado.'
              : `Tu inscripción a ${form.titulo} quedó registrada. ¡Te esperamos!`}
          </p>
          {form.mostrar_en_cartelera !== false && <Link href="/" className="text-link">Volver a la agenda →</Link>}
        </div>
      </div>
    )
  }

  const campos = form.campos ?? []

  return (
    <div className="container public-page registration-page">
      {form.mostrar_en_cartelera !== false && <Link href="/" className="public-back">← Agenda Andrés Merino</Link>}

      <div className="card form-publico">
        <div className="form-hero">
          {marca}
          <h1>{form.titulo}</h1>
          {form.descripcion && slug !== 'capacitacion-nanovic' && <p className="form-desc">{form.descripcion}</p>}

          {(form.fecha_evento || form.hora_evento || form.lugar_evento) && (
            <div className="form-meta">
              {form.fecha_evento && <span>{formatearFechaEvento(form.fecha_evento)}</span>}
              {form.hora_evento && <span>{form.hora_evento}</span>}
              {form.lugar_evento && <span>{form.lugar_evento}</span>}
            </div>
          )}
        </div>

        {enEspera && (
          <div className="alert alert-warning" style={{ margin: '1.2rem 1.5rem 0' }}>
            Cupos completados. Podés anotarte en <strong>lista de espera</strong>.
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {campos.map(campoId => {
            const def = CAMPOS_FORM.find(c => c.id === campoId)
            if (!def) return null
            const opcional = campoId === 'email' && form.email_opcional
            return (
              <div className="field" key={campoId}>
                <label htmlFor={`campo-${campoId}`}>{def.label} {opcional ? <span className="hint">(opcional)</span> : <span className="req">*</span>}</label>
                <input
                  id={`campo-${campoId}`}
                  required={!opcional}
                  maxLength={campoId === 'email' ? 254 : campoId === 'telefono' ? 32 : 500}
                  pattern={campoId === 'telefono' ? '[+0-9.\\s\\(\\)\\-]{7,32}' : campoId === 'dni' ? '[0-9]{6,12}' : undefined}
                  title={campoId === 'telefono' ? 'Ingresá tu teléfono con código de área (solo números y separadores).' : undefined}
                  autoComplete={campoId === 'nombre' ? 'given-name' : campoId === 'apellido' ? 'family-name' : campoId === 'email' ? 'email' : campoId === 'telefono' ? 'tel' : campoId === 'empresa' ? 'organization' : undefined}
                  type={def.tipo === 'email' ? 'email' : campoId === 'telefono' ? 'tel' : 'text'}
                  inputMode={campoId === 'telefono' ? 'tel' : def.tipo === 'numeric' ? 'numeric' : undefined}
                  value={valores[campoId] ?? ''}
                  onChange={e => set(campoId, e.target.value)}
                />
              </div>
            )
          })}

          {(form.campos_custom ?? []).map(c => (
            <div className="field" key={c.id}>
              <label htmlFor={`custom-${c.id}`}>{c.label} <span className="req">*</span></label>
              {c.tipo === 'opciones' ? (
                <select id={`custom-${c.id}`} required value={valores[c.id] ?? ''} onChange={e => set(c.id, e.target.value)}>
                  <option value="" disabled>Seleccioná una opción</option>
                  {(c.opciones ?? []).map(op => <option key={op} value={op}>{op}</option>)}
                </select>
              ) : (
                <input id={`custom-${c.id}`} required maxLength={500} value={valores[c.id] ?? ''} onChange={e => set(c.id, e.target.value)} />
              )}
            </div>
          ))}

          {errorEnvio && <p className="alert alert-error" role="alert">{errorEnvio}</p>}
          <button type="submit" className="btn btn-primary" disabled={enviando} style={{ width: '100%', marginTop: '0.5rem' }}>
            {enviando ? 'Enviando...' : enEspera ? 'Anotarme en lista de espera' : 'Enviar registro'}
          </button>
        </form>
      </div>
    </div>
  )
}
