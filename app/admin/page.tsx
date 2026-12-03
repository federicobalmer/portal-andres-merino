'use client'
import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { cerrarSesionAdmin, estadoSesionAdmin, obtenerActas, verificarAdmin } from '@/app/actions/sorteos'
import type { ModuloSorteo } from '@/components/SorteoArchivado'

const GestorFormularios = dynamic(() => import('@/components/GestorFormularios').then(m => m.GestorFormularios), { loading: () => <p className="panel-loading" role="status">Cargando capacitaciones…</p> })
const SorteoArchivado = dynamic(() => import('@/components/SorteoArchivado'), { loading: () => <p className="panel-loading" role="status">Cargando el archivo…</p> })

const GRUPOS = [
  { nombre: 'Capacitaciones', opciones: [{ id: 'inscripciones', nombre: 'Inscripciones' }, { id: 'anteriores', nombre: 'Anteriores' }] },
  { nombre: 'Sorteos', opciones: [{ id: 'ventas', nombre: 'Ventas' }, { id: 'interno', nombre: 'Interno' }, { id: 'redes', nombre: 'Redes' }, { id: 'actas', nombre: 'Actas' }] },
] as const

type Vista = 'inscripciones' | 'anteriores' | 'actas' | ModuloSorteo

function ActasSorteos() {
  const [actas, setActas] = useState<Record<string, unknown>[] | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let vigente = true
    obtenerActas().then(res => { if (vigente) setActas(res.data) }).catch(() => { if (vigente) setError(true) })
    return () => { vigente = false }
  }, [])

  return (
    <section className="card admin-actas" aria-labelledby="titulo-actas">
      <h2 id="titulo-actas">Actas de sorteos</h2>
      {error ? <p role="alert">No se pudieron cargar las actas.</p>
        : actas === null ? <p role="status">Cargando actas…</p>
        : actas.length === 0 ? <p className="hint">Todavía no hay resultados guardados.</p>
        : actas.map(acta => (
          <details key={String(acta.id)}>
            <summary>{String(acta.criterio)} · {new Date(String(acta.creado_at)).toLocaleString('es-AR')}</summary>
            <pre>{JSON.stringify(acta.resultados, null, 2)}</pre>
          </details>
        ))}
    </section>
  )
}

export default function AdminPage() {
  const router = useRouter()
  const [ingresando, setIngresando] = useState(false)
  const [autenticado, setAutenticado] = useState(false)
  const [usuario, setUsuario] = useState('')
  const [password, setPassword] = useState('')
  const [mostrarPassword, setMostrarPassword] = useState(false)
  const [errorAuth, setErrorAuth] = useState('')

  const [vista, setVista] = useState<Vista>('inscripciones')
  const [errorSalida, setErrorSalida] = useState('')

  useEffect(() => { estadoSesionAdmin().then(r => setAutenticado(r.ok)).catch(() => setErrorAuth('No se pudo verificar la sesión.')) }, [])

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

  async function salir() {
    try {
      await cerrarSesionAdmin()
      setAutenticado(false)
      setVista('inscripciones')
      router.push('/')
    } catch { setErrorSalida('No se pudo cerrar la sesión. Intentá nuevamente.') }
  }

  if (!autenticado) {
    return (
      <div className="admin-login">
        <div className="card" style={{ maxWidth: 360, width: '100%' }}>
          <div className="header">
            <Image src="/logo-andres-merino-blanco.svg" alt="Andrés Merino" width={112} height={58} style={{ margin: '0.75rem 0' }} />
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

  const opcionActiva = vista === 'charla' ? 'anteriores' : vista

  return (
    <div className="admin-shell">
      <div className="admin-contenido">
        <header className="admin-topbar">
          <Image src="/logo-andres-merino-blanco.svg" alt="Andrés Merino" width={104} height={54} className="admin-brand-logo" />
          <button className="btn btn-secondary" onClick={salir}>Cerrar sesión</button>
        </header>
        {errorSalida && <p className="alert alert-error" role="alert">{errorSalida}</p>}

        <main aria-labelledby="admin-eventos-title">
          <h1 id="admin-eventos-title" className="admin-section-title">Eventos</h1>
          <nav className="admin-eventos-nav" aria-label="Secciones de Eventos">
            {GRUPOS.map(grupo => (
              <div key={grupo.nombre} role="group" aria-label={grupo.nombre}>
                <h2>{grupo.nombre}</h2>
                <div className="admin-opciones">
                  {grupo.opciones.map(opcion => {
                    const boton = (
                      <button key={opcion.id} type="button" className={`tab${opcionActiva === opcion.id ? ' active' : ''}`}
                        aria-pressed={opcionActiva === opcion.id} onClick={() => setVista(opcion.id)}>{opcion.nombre}</button>
                    )
                    if (opcion.id !== 'actas') return boton
                    return <div className="admin-opciones" key={opcion.id}>
                      {boton}
                      <Link className="tab" href="/admin/desafio" prefetch={false}>Desafío interno</Link>
                    </div>
                  })}
                </div>
              </div>
            ))}
          </nav>

          {vista === 'inscripciones' || vista === 'anteriores' ? (
            <GestorFormularios key={vista} listado={vista} onAbrirCharla={() => setVista('charla')} />
          ) : vista === 'actas' ? <ActasSorteos /> : (
            <>
              {vista === 'charla' && <button className="btn btn-secondary admin-volver" onClick={() => setVista('anteriores')}>← Volver a capacitaciones anteriores</button>}
              <SorteoArchivado key={vista} modulo={vista} />
            </>
          )}
        </main>
      </div>
    </div>
  )
}
