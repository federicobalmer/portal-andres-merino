import { Suspense } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { listarCartelera } from '@/app/actions/formularios'
import { formatearFechaEvento } from '@/lib/formularios-tipos'

async function Agenda() {
  let items: Awaited<ReturnType<typeof listarCartelera>>
  try {
    items = await listarCartelera()
  } catch {
    return (
      <div className="agenda-empty" role="status">
        <p>No pudimos consultar las capacitaciones.</p>
        <p>Intentá nuevamente en unos minutos.</p>
        <Link className="text-link" href="/eventos" prefetch={false}>Volver a intentar →</Link>
      </div>
    )
  }
  if (items.length === 0) {
    return (
      <div className="agenda-empty">
        <p>Por ahora no hay capacitaciones programadas.</p>
      </div>
    )
  }
  return (
    <div className="agenda-grid">
      {items.map(ev => {
        const disponible = ev.estado === 'abierto' || ev.estado === 'espera'
        const contenido = <>
          <span className="eyebrow">{ev.etiqueta}</span>
          <h2>{ev.titulo}</h2>
          <dl className="agenda-details">
            {ev.fecha_evento && <div><dt>Fecha</dt><dd>{formatearFechaEvento(ev.fecha_evento)}</dd></div>}
            {ev.hora_evento && <div><dt>Horario</dt><dd>{ev.hora_evento}</dd></div>}
            {ev.lugar_evento && <div><dt>Lugar</dt><dd>{ev.lugar_evento}</dd></div>}
          </dl>
          {disponible && <div className="agenda-card-footer">
            <span>{ev.estado === 'espera' ? 'Anotarme en lista de espera' : 'Reservar mi lugar'} <span aria-hidden="true">↗</span></span>
            {ev.limitado && ev.estado === 'abierto' && <small>Cupos limitados</small>}
          </div>}
        </>
        return !disponible
          ? <article key={ev.slug} className="agenda-card agenda-card-completa">{contenido}</article>
          : <Link key={ev.slug} href={`/form/${ev.slug}`} className="agenda-card" prefetch={false}>{contenido}</Link>
      })}
    </div>
  )
}

export default function Home() {
  return (
    <div className="portal-home">
      <header className="portal-topbar">
        <Link href="/" className="portal-brand" aria-label="Portal, inicio">
          <span>Portal</span>
          <Image src="/logo-andres-merino-blanco.svg" alt="Andrés Merino" width={148} height={76} preload />
        </Link>
      </header>
      <main id="contenido">
        <section className="portal-agenda" id="agenda" aria-labelledby="agenda-titulo">
          <div className="agenda-heading"><h1 id="agenda-titulo">Próximas capacitaciones</h1></div>
          <Suspense fallback={<div className="agenda-loading" role="status">Consultando la agenda…</div>}><Agenda /></Suspense>
        </section>
      </main>
      <footer className="portal-footer"><Link href="/admin" prefetch={false}>Administración</Link></footer>
    </div>
  )
}
